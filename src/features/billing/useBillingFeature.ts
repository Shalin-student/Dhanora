import { useCallback } from 'react';
import type { ActivityEntityType, AuthSession, PlanTier } from '../../types/finance';
import { persistAuthSession } from '../../utils/auth';
import { fetchBillingHistory, type ServerInvoice, type SyncClientConfig } from '../../storage/syncClient';
import { defaultQueryCache } from '../query/queryCache';
import { useQuery } from '../query/useQuery';
import type { FinanceAction } from '../../store/financeReducer';
import type { TranslationKey } from '../../i18n';

export function useBillingFeature({
  authSessionRef,
  setAuthSession,
  dispatch,
  markMutated,
  recordAudit,
  pushToast,
  tr,
}: {
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  setAuthSession: React.Dispatch<React.SetStateAction<AuthSession | null>>;
  dispatch: React.Dispatch<FinanceAction>;
  markMutated: () => void;
  recordAudit: (action: string, summary: string, entityType: ActivityEntityType) => void;
  pushToast: (msg: string) => void;
  tr: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}) {
  const upgradePlan = useCallback(
    (tier: PlanTier) => {
      markMutated();
      const trialEndsAt =
        tier === 'plus'
          ? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
          : undefined;
      dispatch({
        type: 'UPDATE_SETTINGS',
        patch: { planTier: tier, trialEndsAt },
      });
      if (authSessionRef.current) {
        const updatedSess: AuthSession = {
          ...authSessionRef.current,
          planTier: tier,
          trialEndsAt,
        };
        persistAuthSession(updatedSess);
        setAuthSession(updatedSess);
      }
      defaultQueryCache.invalidate('billing:');
      recordAudit('settings', tr('audit.upgradePlan', { tier }), 'settings');
      pushToast(tr('toast.planUpdated', { tier }));
    },
    [authSessionRef, dispatch, markMutated, pushToast, recordAudit, setAuthSession, tr]
  );

  return { upgradePlan };
}

export function useBillingInvoicesQuery(config: SyncClientConfig, householdId?: string, enabled = true) {
  return useQuery<ServerInvoice[]>({
    key: `billing:invoices:${householdId ?? 'default'}`,
    queryFn: async () => (await fetchBillingHistory(config))?.invoices ?? [],
    staleTimeMs: 45_000,
    enabled,
  });
}
