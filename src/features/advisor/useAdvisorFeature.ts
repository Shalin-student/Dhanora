import { useCallback, useState } from 'react';
import type { ActivityEntry, AppState, AuthSession } from '../../types/finance';
import { persistAuthSession } from '../../utils/auth';
import {
  acceptServerInvite,
  fetchServerState,
  listAdvisorClients,
  switchAdvisorClient,
  type AdvisorClientSummary,
  type SyncClientConfig,
} from '../../storage/syncClient';
import { defaultQueryCache } from '../query/queryCache';

export function useAdvisorFeature({
  getSyncConfig,
  stateRef,
  authSessionRef,
  setAuthSession,
  applyRemoteSnapshot,
  pushToast,
}: {
  getSyncConfig: () => SyncClientConfig;
  stateRef: React.MutableRefObject<AppState>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  setAuthSession: React.Dispatch<React.SetStateAction<AuthSession | null>>;
  applyRemoteSnapshot: (
    remoteState: AppState,
    remoteRev: number,
    remoteActivity?: ActivityEntry[],
    updatedAt?: string | null
  ) => Promise<void>;
  pushToast: (msg: string) => void;
}) {
  const [advisorClients, setAdvisorClients] = useState<AdvisorClientSummary[]>([]);
  const [advisorGrantRevoked, setAdvisorGrantRevoked] = useState(false);

  const switchAdvisorHousehold = useCallback(
    async (targetHouseholdId: string): Promise<boolean> => {
      const cfg = getSyncConfig();
      const switched = await switchAdvisorClient(cfg, targetHouseholdId);
      if (!switched.ok || !switched.session) {
        if (switched.error === 'GRANT_REVOKED') {
          setAdvisorGrantRevoked(true);
        }
        return false;
      }
      persistAuthSession(switched.session);
      setAuthSession(switched.session);
      authSessionRef.current = switched.session;
      setAdvisorGrantRevoked(false);
      defaultQueryCache.invalidate('transactions:');
      const nextCfg: SyncClientConfig = {
        ...cfg,
        authToken: switched.session.token || cfg.authToken,
      };
      const snap = await fetchServerState(nextCfg);
      if (snap?.state) {
        await applyRemoteSnapshot(snap.state, snap.revision, snap.activity, snap.updatedAt);
      }
      const clients = await listAdvisorClients(nextCfg);
      if (clients) setAdvisorClients(clients);
      pushToast(
        (stateRef.current.settings.language ?? 'en') === 'gu'
          ? `ક્લાયન્ટ ખાતું બદલ્યું: ${switched.session.householdName}`
          : `Switched client workspace: ${switched.session.householdName}`
      );
      return true;
    },
    [applyRemoteSnapshot, authSessionRef, getSyncConfig, pushToast, setAuthSession, stateRef]
  );

  const acceptAdvisorInviteCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      const cfg = getSyncConfig();
      const res = await acceptServerInvite(cfg, code);
      if (!res.ok) return { ok: false, error: res.error };
      if (res.session) {
        persistAuthSession(res.session);
        setAuthSession(res.session);
        authSessionRef.current = res.session;
      }
      setAdvisorGrantRevoked(false);
      defaultQueryCache.invalidate('advisor:');
      defaultQueryCache.invalidate('transactions:');
      const clients = await listAdvisorClients(cfg);
      if (clients) setAdvisorClients(clients);
      const snap = await fetchServerState(cfg);
      if (snap?.state) {
        await applyRemoteSnapshot(snap.state, snap.revision, snap.activity, snap.updatedAt);
      }
      return { ok: true };
    },
    [applyRemoteSnapshot, authSessionRef, getSyncConfig, setAuthSession]
  );

  return {
    advisorClients,
    setAdvisorClients,
    advisorGrantRevoked,
    setAdvisorGrantRevoked,
    switchAdvisorHousehold,
    acceptAdvisorInviteCode,
  };
}
