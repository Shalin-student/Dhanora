import { useCallback, useRef, useState } from 'react';
import type {
  ActivityEntry,
  ActivityEntityType,
  AppState,
  AuthSession,
  FamilyMember,
  ReceiptRecord,
} from '../../types/finance';
import { localizeMemberName, type TranslationKey } from '../../i18n';
import {
  getReceiptRecord,
  sanitizeAndMigrateState,
  saveReceiptRecord,
} from '../../storage/repository';
import {
  checkSyncHealth,
  computeStateDelta,
  fetchServerChanges,
  fetchServerReceipt,
  fetchServerState,
  listAdvisorClients,
  mergeDeltaIntoState,
  pushServerState,
  type AdvisorClientSummary,
  type SyncClientConfig,
} from '../../storage/syncClient';
import { pushDeltaChunksWithRetry } from './deltaChunkRunner';
import type { FinanceAction } from '../../store/financeReducer';
import { SYNC_REVISION_KEY, loadStoredSyncRevision } from '../auth/authBootstrap';
import { defaultQueryCache } from '../query/queryCache';

export type SyncStatus = 'local-only' | 'connecting' | 'synced' | 'offline' | 'conflict';

export interface SyncConflictInfo {
  localRevision: number;
  serverRevision: number;
  serverUpdatedAt: string | null;
  serverState: AppState;
  activity: ActivityEntry[];
}

export function useSyncFeature({
  stateRef,
  authSessionRef,
  activeProfileRef,
  dispatch,
  pushToast,
  tr,
  setAdvisorClients,
  setAdvisorGrantRevoked,
}: {
  stateRef: React.MutableRefObject<AppState>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  activeProfileRef: React.MutableRefObject<FamilyMember>;
  dispatch: React.Dispatch<FinanceAction>;
  pushToast: (msg: string) => void;
  tr: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  setAdvisorClients: React.Dispatch<React.SetStateAction<AdvisorClientSummary[]>>;
  setAdvisorGrantRevoked: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local-only');
  const syncStatusRef = useRef(syncStatus);
  syncStatusRef.current = syncStatus;

  const [syncRevision, setSyncRevision] = useState<number>(loadStoredSyncRevision);
  const syncRevisionRef = useRef(syncRevision);
  syncRevisionRef.current = syncRevision;

  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<SyncConflictInfo | null>(null);
  const syncConflictRef = useRef<SyncConflictInfo | null>(null);
  syncConflictRef.current = syncConflict;

  const lastSyncedStateRef = useRef<AppState | null>(null);
  const serverSupportsDeltaRef = useRef<boolean>(false);
  const clientIdRef = useRef(`tab-${Math.random().toString(36).slice(2, 9)}`);
  const suppressNextPushRef = useRef(false);
  const inFlightSyncRef = useRef<Promise<void> | null>(null);
  const pendingResyncRef = useRef<{ forcePush: boolean; notifyOnOffline: boolean } | null>(null);
  const pendingAuditRef = useRef<{
    action: string;
    summary: string;
    entityType: ActivityEntityType;
  } | null>(null);

  const persistRevision = useCallback(
    (rev: number) => {
      syncRevisionRef.current = rev;
      setSyncRevision(rev);
      try {
        if (typeof localStorage !== 'undefined') {
          const hhId = authSessionRef.current?.householdId || 'default';
          localStorage.setItem(`${SYNC_REVISION_KEY}:${hhId}`, String(rev));
        }
      } catch {
        // ignore
      }
    },
    [authSessionRef]
  );

  const getSyncConfig = useCallback(
    (): SyncClientConfig => ({
      serverUrl: stateRef.current.settings.syncServerUrl,
      syncKey: stateRef.current.settings.syncKey,
      authToken: authSessionRef.current?.token,
    }),
    [authSessionRef, stateRef]
  );

  const applyRemoteSnapshot = useCallback(
    async (
      remoteState: AppState,
      remoteRev: number,
      remoteActivity?: ActivityEntry[],
      updatedAt?: string | null
    ) => {
      const { cleanState } = await sanitizeAndMigrateState({
        ...remoteState,
        auditLog: remoteActivity ?? remoteState.auditLog ?? [],
      });
      lastSyncedStateRef.current = cleanState;
      suppressNextPushRef.current = true;
      dispatch({ type: 'HYDRATE_STATE', payload: cleanState });
      persistRevision(remoteRev);
      if (updatedAt) setLastSyncedAt(updatedAt);
      setSyncStatus('synced');
      defaultQueryCache.invalidate('transactions:');
    },
    [dispatch, persistRevision]
  );

  const runSyncCore = useCallback(
    async (forcePush = false, notifyOnOffline = false) => {
      if (stateRef.current.settings.syncEnabled === false) {
        setSyncStatus('local-only');
        return;
      }
      const config = getSyncConfig();
      setSyncStatus('connecting');
      const health = await checkSyncHealth(config);
      if (!health.available) {
        setSyncStatus('offline');
        if (notifyOnOffline) pushToast(tr('toast.syncOffline'));
        return;
      }

      if (!forcePush && (health.revision ?? 0) > syncRevisionRef.current) {
        // Fast incremental pull when normalized delta sync is supported and baseline exists
        if (
          serverSupportsDeltaRef.current &&
          syncRevisionRef.current > 0 &&
          lastSyncedStateRef.current
        ) {
          const changes = await fetchServerChanges(config, syncRevisionRef.current);
          if (changes?.ok) {
            const merged = mergeDeltaIntoState(stateRef.current, changes);
            await applyRemoteSnapshot(
              merged,
              changes.revision,
              changes.activity,
              changes.updatedAt
            );
            pushToast(tr('toast.syncedRev', { rev: changes.revision }));
            return;
          }
        }
        const remote = await fetchServerState(config);
        if (remote?.state) {
          await applyRemoteSnapshot(
            remote.state,
            remote.revision,
            remote.activity,
            remote.updatedAt
          );
          pushToast(tr('toast.syncedRev', { rev: remote.revision }));
          return;
        }
      }

      const actor = activeProfileRef.current;
      if (actor.role === 'advisor') {
        const remote = await fetchServerState(config);
        if (remote?.state) {
          setAdvisorGrantRevoked(false);
          await applyRemoteSnapshot(
            remote.state,
            remote.revision,
            remote.activity,
            remote.updatedAt
          );
        } else {
          if (authSessionRef.current && !authSessionRef.current.isDemo) {
            const clients = await listAdvisorClients(config);
            if (clients) {
              setAdvisorClients(clients);
              setAdvisorGrantRevoked(
                !clients.some((c) => c.householdId === authSessionRef.current?.householdId)
              );
            }
          }
          setSyncStatus('synced');
        }
        return;
      }

      const auditPayload = pendingAuditRef.current ?? {
        action: 'sync',
        summary: tr('audit.syncDefault', {
          name: localizeMemberName(actor, stateRef.current.settings.language ?? 'en'),
        }),
        entityType: 'sync' as ActivityEntityType,
      };

      // Incremental delta push when baseline state is established on a v5+ normalized backend.
      // Failed chunks retry with backoff up to 3x and NEVER auto-escalate to a full PUT overwrite.
      if (
        !forcePush &&
        serverSupportsDeltaRef.current &&
        syncRevisionRef.current > 0 &&
        lastSyncedStateRef.current
      ) {
        const delta = computeStateDelta(lastSyncedStateRef.current, stateRef.current);
        if (!delta.hasChanges) {
          setSyncStatus('synced');
          return;
        }

        const deltaPushed = await pushDeltaChunksWithRetry({
          config,
          fullDelta: delta,
          initialRevision: syncRevisionRef.current,
          strategy: 'lww',
          actor: {
            memberId: actor.id,
            memberName: actor.name,
            memberAvatar: actor.avatar,
          },
          auditEntry: auditPayload,
          clientId: clientIdRef.current,
          maxItemsPerChunk: 80,
          maxRetries: 3,
          baseBackoffMs: 250,
        });

        if (!deltaPushed.ok) {
          if (deltaPushed.revision > syncRevisionRef.current) {
            persistRevision(deltaPushed.revision);
          }
          setSyncStatus('offline');
          pushToast(tr('toast.syncOffline'));
          return;
        }

        pendingAuditRef.current = null;
        setSyncConflict(null);
        let nextBaseline = stateRef.current;
        const srvUpserts = deltaPushed.serverChanges?.upserts ?? {};
        const srvDeletes = deltaPushed.serverChanges?.deletes ?? {};
        if (
          Object.keys(srvUpserts).length > 0 ||
          Object.keys(srvDeletes).length > 0 ||
          deltaPushed.conflicts.some((c) => c.resolution === 'server_kept')
        ) {
          nextBaseline = mergeDeltaIntoState(nextBaseline, deltaPushed.serverChanges);
          suppressNextPushRef.current = true;
          dispatch({ type: 'HYDRATE_STATE', payload: nextBaseline });
        } else {
          suppressNextPushRef.current = true;
          dispatch({ type: 'REPLACE_AUDIT_LOG', entries: deltaPushed.activity });
        }
        lastSyncedStateRef.current = nextBaseline;
        persistRevision(deltaPushed.revision);
        if (deltaPushed.updatedAt) setLastSyncedAt(deltaPushed.updatedAt);
        setSyncStatus('synced');
        defaultQueryCache.invalidate('transactions:');
        return;
      }

      const pushed = await pushServerState(config, {
        baseRevision: syncRevisionRef.current,
        state: stateRef.current,
        actor: {
          memberId: actor.id,
          memberName: actor.name,
          memberAvatar: actor.avatar,
        },
        auditEntry: auditPayload,
        clientId: clientIdRef.current,
        force: forcePush,
      });

      pendingAuditRef.current = null;

      if (!pushed) {
        setSyncStatus('offline');
        if (notifyOnOffline) pushToast(tr('toast.syncOffline'));
        return;
      }

      if (!pushed.ok && pushed.conflict && pushed.serverState) {
        setSyncStatus('conflict');
        setSyncConflict({
          localRevision: syncRevisionRef.current,
          serverRevision: pushed.serverRevision,
          serverUpdatedAt: pushed.updatedAt,
          serverState: pushed.serverState,
          activity: pushed.activity,
        });
        return;
      }

      if (pushed.ok) {
        setSyncConflict(null);
        lastSyncedStateRef.current = stateRef.current;
        persistRevision(pushed.revision);
        setLastSyncedAt(pushed.updatedAt);
        setSyncStatus('synced');
        suppressNextPushRef.current = true;
        dispatch({ type: 'REPLACE_AUDIT_LOG', entries: pushed.activity });
        defaultQueryCache.invalidate('transactions:');
      }
    },
    [
      activeProfileRef,
      applyRemoteSnapshot,
      authSessionRef,
      dispatch,
      getSyncConfig,
      persistRevision,
      pushToast,
      setAdvisorClients,
      setAdvisorGrantRevoked,
      stateRef,
      tr,
    ]
  );

  // Single-flight mutex: coalesce overlapping debounced/manual syncNow invocations so two PUTs never race
  const syncNow = useCallback(
    async (forcePush = false, notifyOnOffline = false) => {
      if (inFlightSyncRef.current) {
        const prev = pendingResyncRef.current;
        pendingResyncRef.current = {
          forcePush: Boolean(prev?.forcePush || forcePush),
          notifyOnOffline: Boolean(prev?.notifyOnOffline || notifyOnOffline),
        };
        await inFlightSyncRef.current;
        return;
      }
      const runLoop = async (initialForce: boolean, initialNotify: boolean) => {
        let next: { forcePush: boolean; notifyOnOffline: boolean } | null = {
          forcePush: initialForce,
          notifyOnOffline: initialNotify,
        };
        while (next) {
          await runSyncCore(next.forcePush, next.notifyOnOffline);
          next = pendingResyncRef.current;
          pendingResyncRef.current = null;
        }
      };
      const promise = runLoop(forcePush, notifyOnOffline).finally(() => {
        inFlightSyncRef.current = null;
      });
      inFlightSyncRef.current = promise;
      await promise;
    },
    [runSyncCore]
  );

  const resolveSyncConflict = useCallback(
    async (strategy: 'load-server' | 'keep-local') => {
      const conflict = syncConflictRef.current;
      if (!conflict) return;
      if (strategy === 'load-server') {
        await applyRemoteSnapshot(
          conflict.serverState,
          conflict.serverRevision,
          conflict.activity,
          conflict.serverUpdatedAt
        );
        setSyncConflict(null);
        pushToast(tr('toast.mergedConflict'));
        return;
      }
      setSyncConflict(null);
      // Use chunked per-entity delta merge with retry for ANY delta size (no 150-item cap, no destructive full PUT)
      if (serverSupportsDeltaRef.current && lastSyncedStateRef.current) {
        const localDelta = computeStateDelta(lastSyncedStateRef.current, stateRef.current);
        if (localDelta.hasChanges) {
          const config = getSyncConfig();
          const actor = activeProfileRef.current;
          const pushed = await pushDeltaChunksWithRetry({
            config,
            fullDelta: localDelta,
            initialRevision: conflict.serverRevision,
            strategy: 'client-wins',
            actor: {
              memberId: actor.id,
              memberName: actor.name,
              memberAvatar: actor.avatar,
            },
            clientId: clientIdRef.current,
            maxItemsPerChunk: 80,
            maxRetries: 3,
            baseBackoffMs: 250,
          });
          if (!pushed.ok) {
            if (pushed.revision > syncRevisionRef.current) {
              persistRevision(pushed.revision);
            }
            setSyncStatus('offline');
            pushToast(tr('toast.syncOffline'));
            return;
          }
          const merged = mergeDeltaIntoState(conflict.serverState, {
            upserts: localDelta.upserts,
            deletes: localDelta.deletes,
            settings: localDelta.settings,
            emergencyInfo: localDelta.emergencyInfo,
            emergencyDeleted: localDelta.emergencyDeleted,
          });
          await applyRemoteSnapshot(merged, pushed.revision, pushed.activity, pushed.updatedAt);
          pushToast(tr('toast.mergedConflict'));
          return;
        }
      }
      await syncNow(true, true);
    },
    [activeProfileRef, applyRemoteSnapshot, getSyncConfig, persistRevision, pushToast, stateRef, syncNow, tr]
  );

  const downloadEmergencyBackup = useCallback(() => {
    try {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          source: 'dhanora-conflict-backup',
          state: stateRef.current,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dhanora-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore in environments without Blob/URL support
    }
  }, [stateRef]);

  const getReceiptWithSync = useCallback(
    async (receiptId: string): Promise<ReceiptRecord | null> => {
      const local = await getReceiptRecord(receiptId);
      if (local) return local;
      if (import.meta.env.MODE === 'test' || stateRef.current.settings.syncEnabled === false) {
        return null;
      }
      const remote = await fetchServerReceipt(getSyncConfig(), receiptId);
      if (remote) {
        await saveReceiptRecord(remote);
      }
      return remote;
    },
    [getSyncConfig, stateRef]
  );

  return {
    syncStatus,
    setSyncStatus,
    syncStatusRef,
    syncRevision,
    setSyncRevision,
    syncRevisionRef,
    lastSyncedAt,
    setLastSyncedAt,
    syncConflict,
    syncConflictRef,
    lastSyncedStateRef,
    serverSupportsDeltaRef,
    clientIdRef,
    suppressNextPushRef,
    pendingAuditRef,
    persistRevision,
    getSyncConfig,
    applyRemoteSnapshot,
    syncNow,
    resolveSyncConflict,
    downloadEmergencyBackup,
    getReceiptWithSync,
  };
}
