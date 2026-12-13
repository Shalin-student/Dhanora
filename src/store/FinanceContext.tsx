import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type {
  Account,
  AccountRole,
  ActiveView,
  ActivityEntry,
  ActivityEntityType,
  AppLanguage,
  AppSettings,
  AppState,
  AuthSession,
  Category,
  CsvPreset,
  CurrencyCode,
  DebtItem,
  EmergencyVaultMeta,
  FamilyMember,
  InsurancePolicy,
  InvestmentHolding,
  MerchantRule,
  PlanTier,
  ReceiptRecord,
  RecurringRule,
  SavingsGoal,
  SipPlan,
  Transaction,
} from '../types/finance';
import { runDueAutoPost } from '../utils/automation';
import { DEMO_HOUSEHOLD_ID, loadAuthSession, persistAuthSession } from '../utils/auth';
import { getRoleCapabilities, type RoleCapabilities } from '../utils/permissions';
import { localizeMemberName, translate, type TranslationKey } from '../i18n';
import { useAutoLock } from '../hooks/useAutoLock';
import { usePwaStatus } from '../hooks/usePwaStatus';
import { useGlobalShortcuts } from '../hooks/useGlobalShortcuts';
import { financeReducer } from './financeReducer';
import {
  hasIndexedDb,
  loadAppStateFromRepo,
  purgeOrphanReceipts,
  saveAppStateToRepo,
} from '../storage/repository';
import {
  fetchAuthStatus,
  fetchServerChanges,
  fetchServerState,
  fetchSyncHealthDetails,
  mergeDeltaIntoState,
  pushServerState,
  subscribeToSyncEvents,
  type AdvisorClientSummary,
  type SyncClientConfig,
} from '../storage/syncClient';
import {
  LANGUAGE_KEY,
  loadSyncBootstrapState,
  readCachedLanguage,
  type OauthNotice,
} from '../features/auth/authBootstrap';
import { useAuthFeature } from '../features/auth/useAuthFeature';
import {
  useToastQueue,
  type ToastAction,
  type ToastMessage,
} from '../features/toasts/useToastQueue';
import {
  useWorkspaceRouter,
  type LedgerLaunchFilter,
  type LedgerReturnContext,
} from '../features/routing/useWorkspaceRouter';
import {
  useSyncFeature,
  type SyncConflictInfo,
  type SyncStatus,
} from '../features/sync/useSyncFeature';
import { useAdvisorFeature } from '../features/advisor/useAdvisorFeature';
import { useBillingFeature } from '../features/billing/useBillingFeature';
import {
  useLedgerFeature,
  type TransactionSaveNotice,
  type TransactionSaveResult,
} from '../features/ledger/useLedgerFeature';

export type {
  SyncStatus,
  SyncConflictInfo,
  OauthNotice,
  ToastAction,
  ToastMessage,
  TransactionSaveResult,
  TransactionSaveNotice,
  LedgerReturnContext,
  LedgerLaunchFilter,
};

export interface FinanceContextValue {
  state: AppState;
  isStorageHydrated: boolean;
  storageEngine: 'indexeddb' | 'fallback';
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  routeState: 'ok' | 'not-found' | 'restricted';
  attemptedRoutePath: string | null;
  clearRouteRecovery: () => void;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedMemberId: string | 'all';
  setSelectedMemberId: (id: string | 'all') => void;
  authSession: AuthSession | null;
  activeProfile: FamilyMember;
  roleCapabilities: RoleCapabilities;
  getAuthSyncConfig: () => SyncClientConfig;
  signInWithCredentials: (
    email: string,
    password: string,
    redirectView?: ActiveView
  ) => Promise<{ ok: boolean; errorKey?: string }>;
  signUpWithAccount: (options: {
    name: string;
    email: string;
    password: string;
    role: AccountRole;
    planTier?: PlanTier;
    householdName?: string;
    inviteCode?: string;
    baseCurrency?: CurrencyCode;
    redirectView?: ActiveView;
  }) => Promise<{ ok: boolean; errorKey?: string }>;
  enterGuestDemo: (presetIndex?: number) => void;
  enterSampleMonthDemo: (
    targetView?: ActiveView,
    monthKey?: string,
    initialCategoryId?: string | null
  ) => void;
  sampleAmulBillAdded: boolean;
  addSampleAmulBill: () => void;
  resetSampleDemo: () => void;
  leaveSampleToSignup: () => void;
  signOut: () => void;
  deleteHouseholdAccount: () => Promise<boolean>;
  upgradePlan: (tier: PlanTier, billingCycle?: 'monthly' | 'yearly') => void;
  refreshSessionFromServer: () => Promise<void>;
  dispatchStarterTemplate: (nextState: AppState) => void;
  googleOAuthEnabled: boolean;
  oauthNotice: OauthNotice | null;
  dismissOauthNotice: () => void;
  setOauthNoticeCode: (code: string, type?: 'info' | 'error') => void;
  pendingPostAuthPlan: 'plus' | 'advisor' | null;
  clearPendingPostAuthPlan: () => void;
  isOauthOnboardingOpen: boolean;
  dismissOauthOnboarding: () => void;
  syncStatus: SyncStatus;
  syncRevision: number;
  lastSyncedAt: string | null;
  syncConflict: SyncConflictInfo | null;
  advisorClients: AdvisorClientSummary[];
  advisorGrantRevoked: boolean;
  switchAdvisorHousehold: (householdId: string) => Promise<boolean>;
  acceptAdvisorInviteCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  syncNow: (forcePush?: boolean, notifyOnOffline?: boolean) => Promise<void>;
  resolveSyncConflict: (strategy: 'load-server' | 'keep-local') => Promise<void>;
  downloadEmergencyBackup: () => void;
  getReceiptWithSync: (receiptId: string) => Promise<ReceiptRecord | null>;
  isQuickAddOpen: boolean;
  openQuickAdd: (editingTx?: Transaction | null) => void;
  closeQuickAdd: () => void;
  editingTransaction: Transaction | null;
  receiptPreviewTxId: string | null;
  openReceiptPreview: (txId: string) => void;
  closeReceiptPreview: () => void;
  isCommandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  isUnlocked: boolean;
  unlockApp: (pin: string) => Promise<boolean>;
  lockApp: () => void;
  setHouseholdPin: (newPin: string) => Promise<void>;
  disableHouseholdPin: () => void;
  isOnline: boolean;
  canInstallPwa: boolean;
  triggerInstallPwa: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (
    message: string,
    undo?: () => void,
    onFinalize?: () => void,
    action?: ToastAction
  ) => void;
  dismissToast: (id: string, runFinalize?: boolean) => void;
  lastSaveNotice: TransactionSaveNotice | null;
  dismissLastSaveNotice: () => void;
  ledgerLaunchFilter: LedgerLaunchFilter | null;
  openLedgerForCategory: (categoryId: string, returnTo: LedgerReturnContext) => void;
  openLedgerForAccount: (accountId: string, returnTo: LedgerReturnContext) => void;
  clearLedgerLaunchFilter: () => void;
  returnFromLedgerToOverview: () => void;
  restoringOverviewCategoryId: string | null;
  consumeRestoringOverviewCategoryId: () => void;
  addTransaction: (
    tx: Omit<Transaction, 'id' | 'createdAt' | 'baseAmount'> & { clientRequestId?: string }
  ) => Promise<TransactionSaveResult>;
  updateTransaction: (
    id: string,
    patch: Partial<Transaction> & { clientRequestId?: string }
  ) => Promise<TransactionSaveResult>;
  toggleTransactionStatus: (id: string) => void;
  markTransactionsStatus: (ids: string[], status: Transaction['status']) => void;
  deleteTransactions: (ids: string[]) => void;
  reconcileAccountBalance: (accountId: string, statementBalance: number) => void;
  importTransactions: (txs: Transaction[]) => void;
  attachReceiptToTransaction: (
    txId: string,
    receipt: { fileName: string; mimeType: string; dataUrl: string; sizeBytes: number }
  ) => Promise<void>;
  removeReceiptFromTransaction: (txId: string) => Promise<void>;
  settleMemberSplit: (txId: string, memberId: string) => void;
  settleMemberPairIous: (
    fromMemberId: string,
    toMemberId: string,
    amount: number,
    options?: { recordEntry?: boolean; accountId?: string }
  ) => void;
  upsertMember: (member: FamilyMember) => void;
  deleteMember: (id: string) => void;
  upsertAccount: (account: Account) => void;
  deleteAccount: (id: string) => void;
  upsertCategory: (category: Category) => void;
  deleteCategory: (id: string) => void;
  upsertRecurring: (rule: RecurringRule) => void;
  deleteRecurring: (id: string) => void;
  postRecurringDue: (ruleId: string) => void;
  upsertGoal: (goal: SavingsGoal) => void;
  contributeGoal: (goalId: string, amount: number, fromAccountId: string, memberId: string) => void;
  deleteGoal: (id: string) => void;
  upsertDebt: (debt: DebtItem) => void;
  recordDebtPayment: (
    debtId: string,
    amount: number,
    fromAccountId: string,
    memberId: string
  ) => void;
  deleteDebt: (id: string) => void;
  upsertRule: (rule: MerchantRule) => void;
  deleteRule: (id: string) => void;
  upsertInvestment: (holding: InvestmentHolding) => void;
  deleteInvestment: (id: string) => void;
  upsertSip: (sip: SipPlan) => void;
  deleteSip: (id: string) => void;
  recordSipInstallment: (sipId: string) => void;
  upsertPolicy: (policy: InsurancePolicy) => void;
  deletePolicy: (id: string) => void;
  updateEmergencyInfo: (info: EmergencyVaultMeta) => void;
  applyRulesToExistingTransactions: () => number;
  runAutoPostNow: () => number;
  upsertCsvPreset: (preset: CsvPreset) => void;
  deleteCsvPreset: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  restoreState: (nextState: AppState, receiptsToRestore?: ReceiptRecord[]) => Promise<void>;
  resetToDemo: () => void;
  clearAllData: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialAuth] = useState<AuthSession | null>(() => loadAuthSession());
  const [state, dispatch] = useReducer(financeReducer, initialAuth, loadSyncBootstrapState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [isStorageHydrated, setIsStorageHydrated] = useState<boolean>(() => !hasIndexedDb());
  const isHydratedRef = useRef(!hasIndexedDb());
  const hasMutatedBeforeHydrationRef = useRef(false);
  const suppressNextRepoSaveRef = useRef(false);
  const oauthAppliedRemoteRef = useRef(false);
  const storageEngine: 'indexeddb' | 'fallback' = hasIndexedDb() ? 'indexeddb' : 'fallback';

  const [authSession, setAuthSession] = useState<AuthSession | null>(initialAuth);
  const authSessionRef = useRef(authSession);
  authSessionRef.current = authSession;

  const activeProfile = useMemo<FamilyMember>(() => {
    if (authSession) {
      const existing = state.members.find((m) => m.id === authSession.memberId);
      if (existing) {
        return { ...existing, role: authSession.role };
      }
      return {
        id: authSession.memberId,
        name: authSession.name,
        role: authSession.role,
        avatar: authSession.avatar,
        color: authSession.role === 'advisor' ? '#0ea5e9' : '#2563eb',
        monthlyAllowance: authSession.role === 'dependent' ? 250 : 1500,
      };
    }
    return (
      state.members.find((m) => m.role === 'admin') ??
      state.members[0] ?? {
        id: 'm-admin',
        name: 'Admin',
        role: 'admin',
        avatar: '🧑🏽‍💻',
        color: '#2563eb',
        monthlyAllowance: 0,
      }
    );
  }, [authSession, state.members]);
  const activeProfileRef = useRef(activeProfile);
  activeProfileRef.current = activeProfile;

  const tr = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      translate(stateRef.current.settings.language ?? 'en', key, vars),
    []
  );

  const { toasts, pushToast, dismissToast } = useToastQueue();
  const onInstalledToast = useCallback(() => pushToast(tr('toast.installed')), [pushToast, tr]);
  const { isOnline, canInstallPwa, triggerInstallPwa } = usePwaStatus(onInstalledToast);

  const router = useWorkspaceRouter({
    initialAuth,
    authSession,
    activeProfile,
    activeProfileRef,
  });

  // Advisor state bridge for sync <-> advisor feature coordination
  const advisorClientsSetterRef = useRef<React.Dispatch<React.SetStateAction<AdvisorClientSummary[]>>>(() => {});
  const advisorRevokedSetterRef = useRef<React.Dispatch<React.SetStateAction<boolean>>>(() => {});

  const sync = useSyncFeature({
    stateRef,
    authSessionRef,
    activeProfileRef,
    dispatch,
    pushToast,
    tr,
    setAdvisorClients: (val) => advisorClientsSetterRef.current(val),
    setAdvisorGrantRevoked: (val) => advisorRevokedSetterRef.current(val),
  });

  const advisor = useAdvisorFeature({
    getSyncConfig: sync.getSyncConfig,
    stateRef,
    authSessionRef,
    setAuthSession,
    applyRemoteSnapshot: sync.applyRemoteSnapshot,
    pushToast,
  });
  advisorClientsSetterRef.current = advisor.setAdvisorClients;
  advisorRevokedSetterRef.current = advisor.setAdvisorGrantRevoked;

  const markMutated = useCallback(() => {
    hasMutatedBeforeHydrationRef.current = true;
  }, []);

  const recordAudit = useCallback(
    (action: string, summary: string, entityType: ActivityEntityType) => {
      const actor = activeProfileRef.current;
      const entry: ActivityEntry = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        memberId: actor.id,
        memberName: actor.name,
        memberAvatar: actor.avatar,
        action,
        summary,
        entityType,
        createdAt: new Date().toISOString(),
      };
      sync.pendingAuditRef.current = { action, summary, entityType };
      dispatch({ type: 'APPEND_AUDIT_LOG', entry });
    },
    [sync.pendingAuditRef]
  );

  const ledger = useLedgerFeature({
    stateRef,
    authSessionRef,
    syncStatusRef: sync.syncStatusRef,
    selectedMonthRef: router.selectedMonthRef,
    setSelectedMonth: router.setSelectedMonth,
    setRawSelectedMemberId: router.setRawSelectedMemberId,
    suppressNextRepoSaveRef,
    dispatch,
    getSyncConfig: sync.getSyncConfig,
    markMutated,
    recordAudit,
    pushToast,
    tr,
  });

  const auth = useAuthFeature({
    state,
    stateRef,
    authSession,
    setAuthSession,
    authSessionRef,
    dispatch,
    getSyncConfig: sync.getSyncConfig,
    selectedMonthRef: router.selectedMonthRef,
    setSelectedMonth: router.setSelectedMonth,
    setRawActiveView: router.setRawActiveView,
    setRawSelectedMemberId: router.setRawSelectedMemberId,
    setRouteState: router.setRouteState,
    setAttemptedRoutePath: router.setAttemptedRoutePath,
    setLedgerLaunchFilter: router.setLedgerLaunchFilter,
    setRestoringOverviewCategoryId: router.setRestoringOverviewCategoryId,
    setLastSaveNotice: ledger.setLastSaveNotice,
    setSyncStatus: sync.setSyncStatus,
    syncRevisionRef: sync.syncRevisionRef,
    setSyncRevision: sync.setSyncRevision,
    suppressNextPushRef: sync.suppressNextPushRef,
    oauthAppliedRemoteRef,
    setAdvisorClients: advisor.setAdvisorClients,
    setAdvisorGrantRevoked: advisor.setAdvisorGrantRevoked,
    markMutated,
    recordAudit,
    pushToast,
    tr,
  });

  const billing = useBillingFeature({
    authSessionRef,
    setAuthSession,
    dispatch,
    markMutated,
    recordAudit,
    pushToast,
    tr,
  });

  useAutoLock(
    state.settings.pinEnabled,
    state.settings.autoLockMinutes,
    auth.isUnlocked,
    auth.lockApp
  );

  // Modal state
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [receiptPreviewTxId, setReceiptPreviewTxId] = useState<string | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const openQuickAdd = useCallback(
    (editingTx: Transaction | null = null) => {
      if (!getRoleCapabilities(activeProfileRef.current.role).canWriteLedger) {
        const lang = stateRef.current.settings.language ?? 'en';
        pushToast(
          lang === 'gu'
            ? 'સલાહકાર ખાતું ફક્ત વાંચવા માટે છે — ફેરફાર કરવાની પરવાનગી નથી.'
            : 'Advisor accounts are read-only — editing household entries is disabled.'
        );
        return;
      }
      setEditingTransaction(editingTx);
      setIsQuickAddOpen(true);
    },
    [pushToast]
  );

  const closeQuickAdd = useCallback(() => {
    setIsQuickAddOpen(false);
    setEditingTransaction(null);
  }, []);
  const openReceiptPreview = useCallback((txId: string) => setReceiptPreviewTxId(txId), []);
  const closeReceiptPreview = useCallback(() => setReceiptPreviewTxId(null), []);
  const openCommandPalette = useCallback(() => setIsCommandPaletteOpen(true), []);
  const closeCommandPalette = useCallback(() => setIsCommandPaletteOpen(false), []);
  const toggleCommandPalette = useCallback(() => setIsCommandPaletteOpen((open) => !open), []);
  const openQuickAddBlank = useCallback(() => openQuickAdd(null), [openQuickAdd]);

  useGlobalShortcuts({
    isAnyModalOpen: isCommandPaletteOpen || isQuickAddOpen || Boolean(receiptPreviewTxId),
    onToggleCommandPalette: toggleCommandPalette,
    onOpenQuickAdd: openQuickAddBlank,
  });

  // Google OAuth redirect hydration on mount
  const [isOauthHydrating, setIsOauthHydrating] = useState<boolean>(
    auth.initialOauthQuery.oauth === 'ok'
  );
  useEffect(() => {
    let active = true;
    const { oauth, oauthNew, postAuthPlan, authError } = auth.initialOauthQuery;
    const hasOauthParams = Boolean(oauth || oauthNew || postAuthPlan || authError);

    if (hasOauthParams) {
      try {
        if (
          typeof window !== 'undefined' &&
          (window.location.pathname !== '/' || window.location.search)
        ) {
          window.history.replaceState({}, '', '/');
        }
      } catch {
        // ignore
      }
    }

    if (authError) {
      auth.setOauthNoticeCode(authError);
    }

    if (oauth === 'ok') {
      setIsOauthHydrating(true);
      oauthAppliedRemoteRef.current = false;
      (async () => {
        try {
          const config = sync.getSyncConfig();
          const status = await fetchAuthStatus(config);
          if (!active) return;
          if (status) {
            auth.setGoogleOAuthEnabled(Boolean(status.googleOAuthConfigured));
          }
          if (status?.session) {
            persistAuthSession(status.session);
            const validPlan =
              postAuthPlan === 'plus' || postAuthPlan === 'advisor' ? postAuthPlan : null;
            const targetView: ActiveView =
              validPlan && status.session.role !== 'dependent' ? 'pricing' : 'dashboard';
            auth.applySessionTransition(status.session, undefined, targetView);
            if (validPlan && status.session.role !== 'dependent') {
              auth.setPendingPostAuthPlan(validPlan);
            } else if (oauthNew && status.session.role === 'admin') {
              auth.setIsOauthOnboardingOpen(true);
            }
            pushToast(tr('toast.signedInAs', { name: status.session.name }));

            if (!status.session.isDemo && stateRef.current.settings.syncEnabled !== false) {
              const remote = await fetchServerState({
                ...config,
                authToken: status.session.token,
              });
              if (active && remote?.state) {
                oauthAppliedRemoteRef.current = true;
                await sync.applyRemoteSnapshot(
                  remote.state,
                  remote.revision,
                  remote.activity,
                  remote.updatedAt
                );
                if (remote.state.settings.pinEnabled) {
                  auth.setIsUnlocked(false);
                }
              }
            }
          } else {
            auth.setOauthNoticeCode('google_oauth_failed', 'error');
            if (authSessionRef.current?.isDemo || status !== null) {
              persistAuthSession(null);
              setAuthSession(null);
              authSessionRef.current = null;
            }
          }
        } catch {
          if (active) {
            auth.setOauthNoticeCode('google_oauth_failed', 'error');
            if (authSessionRef.current?.isDemo) {
              persistAuthSession(null);
              setAuthSession(null);
              authSessionRef.current = null;
            }
          }
        } finally {
          if (active) {
            setIsOauthHydrating(false);
          }
        }
      })();
      return () => {
        active = false;
      };
    }

    const forcedProd =
      typeof globalThis !== 'undefined' &&
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
        ?.MODE === 'production';
    if (import.meta.env.MODE !== 'test' || forcedProd) {
      void fetchSyncHealthDetails(sync.getSyncConfig()).then((health) => {
        if (active && health.available) {
          auth.setGoogleOAuthEnabled(Boolean(health.googleOAuthConfigured));
          sync.serverSupportsDeltaRef.current = Boolean((health.schemaVersion ?? 0) >= 5);
        }
      });
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.initialOauthQuery]);

  // Hydrate per-household from IndexedDB & connect normalized server sync
  useEffect(() => {
    let active = true;
    const forcedProdEnv =
      typeof globalThis !== 'undefined' &&
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
        ?.MODE === 'production';
    const isTestEnv = import.meta.env.MODE === 'test' && !forcedProdEnv;
    const currentSess = authSessionRef.current;

    if (isOauthHydrating) {
      return () => {
        active = false;
      };
    }

    if (!currentSess) {
      if (!isTestEnv && auth.initialOauthQuery.oauth !== 'ok') {
        void fetchAuthStatus().then((status) => {
          if (!active || !status) return;
          auth.setGoogleOAuthEnabled(Boolean(status.googleOAuthConfigured));
          if (status.session) {
            persistAuthSession(status.session);
            auth.applySessionTransition(status.session);
          }
        });
      }
      isHydratedRef.current = true;
      setIsStorageHydrated(true);
      return () => {
        active = false;
      };
    }

    const hhId = currentSess.householdId || (currentSess.isDemo ? DEMO_HOUSEHOLD_ID : 'default');

    (async () => {
      let currentLocal = stateRef.current;

      if (hasIndexedDb() && !currentSess.isSampleHousehold) {
        try {
          const { state: loaded, migratedFromLegacy } = await loadAppStateFromRepo(hhId);
          if (!active) return;

          if (loaded && !hasMutatedBeforeHydrationRef.current && !oauthAppliedRemoteRef.current) {
            const explicitLang = readCachedLanguage();
            const mergedLoaded =
              explicitLang && loaded.settings.language !== explicitLang
                ? { ...loaded, settings: { ...loaded.settings, language: explicitLang } }
                : loaded;
            const { nextState, postedCount, postedTitles } = runDueAutoPost(mergedLoaded);
            currentLocal = nextState;
            sync.suppressNextPushRef.current = true;
            dispatch({ type: 'HYDRATE_STATE', payload: nextState });
            if (loaded.settings.pinEnabled) {
              auth.setIsUnlocked(false);
            }
            if (migratedFromLegacy) {
              pushToast(tr('toast.migratedIdb'));
            }
            if (postedCount > 0) {
              pushToast(
                tr('toast.autoPostedCount', {
                  count: postedCount,
                  noun: postedCount === 1 ? tr('toast.itemSingular') : tr('toast.itemPlural'),
                  titles: postedTitles.join(', '),
                }),
                () => dispatch({ type: 'RESTORE_STATE', payload: loaded })
              );
            }
            void purgeOrphanReceipts(nextState.transactions);
          } else {
            await saveAppStateToRepo(stateRef.current, hhId);
            if (oauthAppliedRemoteRef.current) {
              sync.suppressNextPushRef.current = false;
            }
            void purgeOrphanReceipts(stateRef.current.transactions);
          }
        } catch {
          // Fallback safely
        } finally {
          if (active) {
            isHydratedRef.current = true;
            setIsStorageHydrated(true);
          }
        }
      }

      if (!active || isTestEnv || currentSess.isDemo || currentLocal.settings.syncEnabled === false) {
        oauthAppliedRemoteRef.current = false;
        return;
      }

      const config: SyncClientConfig = {
        serverUrl: currentLocal.settings.syncServerUrl,
        syncKey: currentLocal.settings.syncKey,
        authToken: currentSess.token,
      };
      const health = await fetchSyncHealthDetails(config);
      if (!active) return;

      if (!health.available) {
        oauthAppliedRemoteRef.current = false;
        sync.setSyncStatus('offline');
        return;
      }
      auth.setGoogleOAuthEnabled(Boolean(health.googleOAuthConfigured));
      sync.serverSupportsDeltaRef.current = Boolean((health.schemaVersion ?? 0) >= 5);

      const remote = await fetchServerState(config);
      if (!active) return;

      if (!remote) {
        oauthAppliedRemoteRef.current = false;
        const statusOnServer = await fetchAuthStatus(config);
        if (active) {
          if (statusOnServer) {
            auth.setGoogleOAuthEnabled(Boolean(statusOnServer.googleOAuthConfigured));
            if (!statusOnServer.session) {
              persistAuthSession(null);
              setAuthSession(null);
              authSessionRef.current = null;
              sync.setSyncStatus('local-only');
            }
          } else {
            sync.setSyncStatus('offline');
          }
        }
        return;
      }

      const hadOauthRemote = oauthAppliedRemoteRef.current;
      oauthAppliedRemoteRef.current = false;

      if (remote && remote.state && remote.revision > 0) {
        if (
          (!hadOauthRemote &&
            (sync.syncRevisionRef.current === 0 || remote.revision >= sync.syncRevisionRef.current) &&
            !hasMutatedBeforeHydrationRef.current) ||
          (hadOauthRemote &&
            remote.revision > sync.syncRevisionRef.current &&
            !hasMutatedBeforeHydrationRef.current)
        ) {
          await sync.applyRemoteSnapshot(
            remote.state,
            remote.revision,
            remote.activity,
            remote.updatedAt
          );
          if (remote.state.settings.pinEnabled) {
            auth.setIsUnlocked(false);
          }
        } else {
          sync.lastSyncedStateRef.current = remote.state;
          sync.setSyncStatus('synced');
        }
      } else {
        const actor = activeProfileRef.current;
        const pushed = await pushServerState(config, {
          baseRevision: 0,
          state: currentLocal,
          actor: {
            memberId: actor.id,
            memberName: actor.name,
            memberAvatar: actor.avatar,
          },
          auditEntry: {
            action: 'init',
            summary: tr('audit.initSync', {
              name: localizeMemberName(actor, stateRef.current.settings.language ?? 'en'),
            }),
            entityType: 'sync',
          },
          clientId: sync.clientIdRef.current,
        });
        if (active && pushed?.ok) {
          sync.lastSyncedStateRef.current = currentLocal;
          sync.persistRevision(pushed.revision);
          sync.setLastSyncedAt(pushed.updatedAt);
          sync.setSyncStatus('synced');
          sync.suppressNextPushRef.current = true;
          dispatch({ type: 'REPLACE_AUDIT_LOG', entries: pushed.activity });
        } else if (active && pushed && !pushed.ok && pushed.conflict && pushed.serverState) {
          await sync.applyRemoteSnapshot(
            pushed.serverState,
            pushed.serverRevision,
            pushed.activity,
            pushed.updatedAt
          );
          if (pushed.serverState.settings.pinEnabled) {
            auth.setIsUnlocked(false);
          }
        } else if (active && !pushed) {
          sync.setSyncStatus('offline');
        }
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authSession?.householdId,
    authSession?.userId,
    authSession?.isDemo,
    isOauthHydrating,
    auth.initialOauthQuery.oauth,
  ]);

  // Real-time SSE listener using incremental delta feed when supported
  useEffect(() => {
    const forcedProdEnv =
      typeof globalThis !== 'undefined' &&
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
        ?.MODE === 'production';
    if (
      (import.meta.env.MODE === 'test' && !forcedProdEnv) ||
      !authSession ||
      authSession.isDemo ||
      state.settings.syncEnabled === false ||
      sync.syncStatus !== 'synced'
    ) {
      return;
    }
    const config: SyncClientConfig = {
      serverUrl: state.settings.syncServerUrl,
      syncKey: state.settings.syncKey,
      authToken: authSession.token,
    };

    return subscribeToSyncEvents(config, async (evt) => {
      if (evt.clientId === sync.clientIdRef.current) return;
      if (evt.revision <= sync.syncRevisionRef.current) return;

      if (sync.serverSupportsDeltaRef.current && sync.syncRevisionRef.current > 0) {
        const deltaFeed = await fetchServerChanges(config, sync.syncRevisionRef.current);
        if (deltaFeed?.ok) {
          const merged = mergeDeltaIntoState(stateRef.current, deltaFeed);
          await sync.applyRemoteSnapshot(
            merged,
            deltaFeed.revision,
            deltaFeed.activity,
            deltaFeed.updatedAt
          );
          pushToast(
            evt.actorName
              ? tr('toast.syncedFromActor', { actor: evt.actorName })
              : tr('toast.syncedRemoteRev', { rev: deltaFeed.revision })
          );
          return;
        }
      }

      const remote = await fetchServerState(config);
      if (remote?.state) {
        await sync.applyRemoteSnapshot(
          remote.state,
          remote.revision,
          remote.activity,
          remote.updatedAt
        );
        pushToast(
          evt.actorName
            ? tr('toast.syncedFromActor', { actor: evt.actorName })
            : tr('toast.syncedRemoteRev', { rev: remote.revision })
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authSession,
    sync.syncStatus,
    state.settings.syncEnabled,
    state.settings.syncServerUrl,
    state.settings.syncKey,
  ]);

  // Persist locally & debounce incremental sync push on state mutations
  useEffect(() => {
    if (!authSession) return;
    if (!isHydratedRef.current && hasIndexedDb()) return;
    const hhId = authSession.householdId || (authSession.isDemo ? DEMO_HOUSEHOLD_ID : 'default');
    let saveTimer: number | undefined;
    if (suppressNextRepoSaveRef.current) {
      suppressNextRepoSaveRef.current = false;
    } else if (import.meta.env.MODE === 'test') {
      void saveAppStateToRepo(state, hhId).catch(() => {});
    } else {
      saveTimer = window.setTimeout(() => {
        void saveAppStateToRepo(stateRef.current, hhId).catch(() => {});
      }, 250);
    }

    if (sync.suppressNextPushRef.current) {
      sync.suppressNextPushRef.current = false;
      return;
    }

    const forcedProdEnv =
      typeof globalThis !== 'undefined' &&
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
        ?.MODE === 'production';
    if (
      (import.meta.env.MODE === 'test' && !forcedProdEnv) ||
      authSession.isDemo ||
      state.settings.syncEnabled === false ||
      sync.syncStatusRef.current === 'local-only' ||
      sync.syncConflictRef.current !== null ||
      activeProfileRef.current.role === 'advisor'
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void sync.syncNow(false);
    }, 500);

    return () => {
      if (saveTimer !== undefined) window.clearTimeout(saveTimer);
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authSession, state]);

  // Apply theme, language, and SEO meta tags to <html>
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const dark =
      state.settings.theme === 'dark' || (state.settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', dark);

    const activeLang: AppLanguage = state.settings.language === 'gu' ? 'gu' : 'en';
    root.lang = activeLang;
    document.title = translate(activeLang, 'meta.docTitle');

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const pathname = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
      const INDEXABLE_PUBLIC_PATHS = new Set([
        '/',
        '/pricing',
        '/calculators',
        '/privacy',
        '/terms',
        '/refund-policy',
        '/contact',
      ]);
      const isNoIndexRoute =
        Boolean(authSession) ||
        router.routeState !== 'ok' ||
        !INDEXABLE_PUBLIC_PATHS.has(pathname);
      let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.content = isNoIndexRoute ? 'noindex, nofollow' : 'index, follow';

      let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (isNoIndexRoute) {
        if (canonicalLink) canonicalLink.remove();
      } else {
        if (!canonicalLink) {
          canonicalLink = document.createElement('link');
          canonicalLink.rel = 'canonical';
          document.head.appendChild(canonicalLink);
        }
        canonicalLink.href = `${window.location.origin}${pathname}`;
      }
    }

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LANGUAGE_KEY, activeLang);
      }
    } catch {
      // ignore
    }
  }, [state.settings.theme, state.settings.language, authSession, router.activeView, router.routeState]);

  const value: FinanceContextValue = {
    state,
    isStorageHydrated,
    storageEngine,
    activeView: router.activeView,
    setActiveView: router.setActiveView,
    routeState: router.routeState,
    attemptedRoutePath: router.attemptedRoutePath,
    clearRouteRecovery: router.clearRouteRecovery,
    selectedMonth: router.selectedMonth,
    setSelectedMonth: router.setSelectedMonth,
    selectedMemberId: router.selectedMemberId,
    setSelectedMemberId: router.setSelectedMemberId,
    authSession,
    activeProfile,
    roleCapabilities: router.roleCapabilities,
    getAuthSyncConfig: sync.getSyncConfig,
    signInWithCredentials: auth.signInWithCredentials,
    signUpWithAccount: auth.signUpWithAccount,
    enterGuestDemo: auth.enterGuestDemo,
    enterSampleMonthDemo: auth.enterSampleMonthDemo,
    sampleAmulBillAdded: auth.sampleAmulBillAdded,
    addSampleAmulBill: auth.addSampleAmulBill,
    resetSampleDemo: auth.resetSampleDemo,
    leaveSampleToSignup: auth.leaveSampleToSignup,
    signOut: auth.signOut,
    deleteHouseholdAccount: auth.deleteHouseholdAccount,
    upgradePlan: billing.upgradePlan,
    refreshSessionFromServer: auth.refreshSessionFromServer,
    dispatchStarterTemplate: ledger.dispatchStarterTemplate,
    googleOAuthEnabled: auth.googleOAuthEnabled,
    oauthNotice: auth.oauthNotice,
    dismissOauthNotice: auth.dismissOauthNotice,
    setOauthNoticeCode: auth.setOauthNoticeCode,
    pendingPostAuthPlan: auth.pendingPostAuthPlan,
    clearPendingPostAuthPlan: auth.clearPendingPostAuthPlan,
    isOauthOnboardingOpen: auth.isOauthOnboardingOpen,
    dismissOauthOnboarding: auth.dismissOauthOnboarding,
    syncStatus: sync.syncStatus,
    syncRevision: sync.syncRevision,
    lastSyncedAt: sync.lastSyncedAt,
    syncConflict: sync.syncConflict,
    advisorClients: advisor.advisorClients,
    advisorGrantRevoked: advisor.advisorGrantRevoked,
    switchAdvisorHousehold: advisor.switchAdvisorHousehold,
    acceptAdvisorInviteCode: advisor.acceptAdvisorInviteCode,
    syncNow: sync.syncNow,
    resolveSyncConflict: sync.resolveSyncConflict,
    downloadEmergencyBackup: sync.downloadEmergencyBackup,
    getReceiptWithSync: sync.getReceiptWithSync,
    isQuickAddOpen,
    openQuickAdd,
    closeQuickAdd,
    editingTransaction,
    receiptPreviewTxId,
    openReceiptPreview,
    closeReceiptPreview,
    isCommandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
    isUnlocked: auth.isUnlocked,
    unlockApp: auth.unlockApp,
    lockApp: auth.lockApp,
    setHouseholdPin: auth.setHouseholdPin,
    disableHouseholdPin: auth.disableHouseholdPin,
    isOnline,
    canInstallPwa,
    triggerInstallPwa,
    toasts,
    pushToast,
    dismissToast,
    lastSaveNotice: ledger.lastSaveNotice,
    dismissLastSaveNotice: ledger.dismissLastSaveNotice,
    ledgerLaunchFilter: router.ledgerLaunchFilter,
    openLedgerForCategory: router.openLedgerForCategory,
    openLedgerForAccount: router.openLedgerForAccount,
    clearLedgerLaunchFilter: router.clearLedgerLaunchFilter,
    returnFromLedgerToOverview: router.returnFromLedgerToOverview,
    restoringOverviewCategoryId: router.restoringOverviewCategoryId,
    consumeRestoringOverviewCategoryId: router.consumeRestoringOverviewCategoryId,
    addTransaction: ledger.addTransaction,
    updateTransaction: ledger.updateTransaction,
    toggleTransactionStatus: ledger.toggleTransactionStatus,
    markTransactionsStatus: ledger.markTransactionsStatus,
    deleteTransactions: ledger.deleteTransactions,
    reconcileAccountBalance: ledger.reconcileAccountBalance,
    importTransactions: ledger.importTransactions,
    attachReceiptToTransaction: ledger.attachReceiptToTransaction,
    removeReceiptFromTransaction: ledger.removeReceiptFromTransaction,
    settleMemberSplit: ledger.settleMemberSplit,
    settleMemberPairIous: ledger.settleMemberPairIous,
    upsertMember: ledger.upsertMember,
    deleteMember: ledger.deleteMember,
    upsertAccount: ledger.upsertAccount,
    deleteAccount: ledger.deleteAccount,
    upsertCategory: ledger.upsertCategory,
    deleteCategory: ledger.deleteCategory,
    upsertRecurring: ledger.upsertRecurring,
    deleteRecurring: ledger.deleteRecurring,
    postRecurringDue: ledger.postRecurringDue,
    upsertGoal: ledger.upsertGoal,
    contributeGoal: ledger.contributeGoal,
    deleteGoal: ledger.deleteGoal,
    upsertDebt: ledger.upsertDebt,
    recordDebtPayment: ledger.recordDebtPayment,
    deleteDebt: ledger.deleteDebt,
    upsertRule: ledger.upsertRule,
    deleteRule: ledger.deleteRule,
    upsertInvestment: ledger.upsertInvestment,
    deleteInvestment: ledger.deleteInvestment,
    upsertSip: ledger.upsertSip,
    deleteSip: ledger.deleteSip,
    recordSipInstallment: ledger.recordSipInstallment,
    upsertPolicy: ledger.upsertPolicy,
    deletePolicy: ledger.deletePolicy,
    updateEmergencyInfo: ledger.updateEmergencyInfo,
    applyRulesToExistingTransactions: ledger.applyRulesToExistingTransactions,
    runAutoPostNow: ledger.runAutoPostNow,
    upsertCsvPreset: ledger.upsertCsvPreset,
    deleteCsvPreset: ledger.deleteCsvPreset,
    updateSettings: ledger.updateSettings,
    restoreState: ledger.restoreState,
    resetToDemo: ledger.resetToDemo,
    clearAllData: ledger.clearAllData,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
