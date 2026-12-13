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
  pushServerDelta,
  pushServerState,
  type AdvisorClientSummary,
  type SyncClientConfig,
} from '../../storage/syncClient';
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

      // Incremental delta push when baseline state is established on a v5+ normalized backend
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
        const pushDeltaChunks = async (
          fullDelta: ReturnType<typeof computeStateDelta>,
          strategy: 'lww' | 'client-wins' = 'lww'
        ) => {
          // Paginate oversized deltas (>150 items) into safe D1 chunks instead of falling back to a full snapshot
          const chunks: Array<Partial<ReturnType<typeof computeStateDelta>>> = [];
          const MAX_ITEMS = 150;
          if (fullDelta.changeCount <= MAX_ITEMS) {
            chunks.push(fullDelta);
          } else {
            let curUpserts: Record<string, unknown[]> = {};
            let curDeletes: Record<string, string[]> = {};
            let count = 0;
            const flush = () => {
              if (count > 0) {
                chunks.push({ upserts: curUpserts, deletes: curDeletes });
                curUpserts = {};
                curDeletes = {};
                count = 0;
              }
            };
            for (const [col, items] of Object.entries(fullDelta.upserts ?? {})) {
              for (const item of items ?? []) {
                if (!curUpserts[col]) curUpserts[col] = [];
                curUpserts[col].push(item);
                count += 1;
                if (count >= MAX_ITEMS) flush();
              }
            }
            for (const [col, ids] of Object.entries(fullDelta.deletes ?? {})) {
              for (const id of ids ?? []) {
                if (!curDeletes[col]) curDeletes[col] = [];
                curDeletes[col].push(id);
                count += 1;
                if (count >= MAX_ITEMS) flush();
              }
            }
            flush();
            if (
              fullDelta.settings !== undefined ||
              fullDelta.emergencyInfo !== undefined ||
              fullDelta.emergencyDeleted
            ) {
              const tail = chunks[chunks.length - 1] ?? { upserts: {}, deletes: {} };
              if (chunks.length === 0) chunks.push(tail);
              if (fullDelta.settings !== undefined) tail.settings = fullDelta.settings;
              if (fullDelta.emergencyInfo !== undefined) tail.emergencyInfo = fullDelta.emergencyInfo;
              if (fullDelta.emergencyDeleted) tail.emergencyDeleted = true;
            }
          }

          let latestResp = null;
          let runningRev = syncRevisionRef.current;
          const clientTs = new Date().toISOString();
          for (let idx = 0; idx < chunks.length; idx += 1) {
            const resp = await pushServerDelta(config, {
              baseRevision: runningRev,
              delta: chunks[idx],
              strategy,
              clientUpdatedAt: clientTs,
              actor: {
                memberId: actor.id,
                memberName: actor.name,
                memberAvatar: actor.avatar,
              },
              auditEntry: idx === chunks.length - 1 ? auditPayload : undefined,
              clientId: clientIdRef.current,
            });
            if (!resp?.ok) return null;
            runningRev = resp.revision;
            latestResp = resp;
          }
          return latestResp;
        };

        const deltaPushed = await pushDeltaChunks(delta, 'lww');
        if (deltaPushed?.ok) {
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
          setLastSyncedAt(deltaPushed.updatedAt);
          setSyncStatus('synced');
          defaultQueryCache.invalidate('transactions:');
          return;
        }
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
      // Prefer non-destructive per-entity delta merge (keeping local edits without tombstoning untouched peer entries)
      if (serverSupportsDeltaRef.current && lastSyncedStateRef.current) {
        const localDelta = computeStateDelta(lastSyncedStateRef.current, stateRef.current);
        if (localDelta.hasChanges && localDelta.changeCount <= 150) {
          const config = getSyncConfig();
          const actor = activeProfileRef.current;
          const pushed = await pushServerDelta(config, {
            baseRevision: conflict.serverRevision,
            delta: localDelta,
            strategy: 'client-wins',
            clientUpdatedAt: new Date().toISOString(),
            actor: {
              memberId: actor.id,
              memberName: actor.name,
              memberAvatar: actor.avatar,
            },
            clientId: clientIdRef.current,
          });
          if (pushed?.ok) {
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
      }
      await syncNow(true, true);
    },
    [activeProfileRef, applyRemoteSnapshot, getSyncConfig, pushToast, stateRef, syncNow, tr]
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
