import { useCallback, useMemo, useRef, useState } from 'react';
import type {
  AccountRole,
  ActiveView,
  ActivityEntityType,
  AppLanguage,
  AppState,
  AuthSession,
  CurrencyCode,
  PlanTier,
} from '../../types/finance';
import { createCleanHouseholdSeed, createSeedState } from '../../data/seed';
import { getIndianSampleReceipts } from '../../data/indianSampleSeed';
import {
  applySampleAmulOverlay,
  getEffectiveIndianSampleState,
  readSampleAmulBillFlag,
  writeSampleAmulBillFlag,
} from '../../data/sampleOverlay';
import {
  clearRegisteredUsersCache,
  createGuestDemoSession,
  createIndianSampleSession,
  deleteAccountFromServer,
  logoutFromServer,
  persistAuthSession,
  signInAccount,
  signUpAccount,
} from '../../utils/auth';
import { todayISO } from '../../utils/calculations';
import { createPinCredentials, verifyPinAgainstSettings } from '../../utils/security';
import { translate, type TranslationKey } from '../../i18n';
import {
  clearAllReceiptRecords,
  deleteAppStateFromRepo,
  saveAppStateToRepo,
  saveReceiptRecord,
} from '../../storage/repository';
import {
  fetchAuthStatus,
  listAdvisorClients,
  type AdvisorClientSummary,
  type SyncClientConfig,
} from '../../storage/syncClient';
import type { FinanceAction } from '../../store/financeReducer';
import type { LedgerLaunchFilter } from '../routing/useWorkspaceRouter';
import type { SyncStatus } from '../sync/useSyncFeature';
import {
  OAUTH_ERROR_MAP,
  loadSyncBootstrapState,
  parseOauthQueryFromLocation,
  readCachedLanguage,
  type OauthNotice,
  type ParsedOauthQuery,
} from './authBootstrap';
import { defaultQueryCache } from '../query/queryCache';

export function useAuthFeature({
  state,
  stateRef,
  authSession,
  setAuthSession,
  authSessionRef,
  dispatch,
  getSyncConfig,
  selectedMonthRef,
  setSelectedMonth,
  setRawActiveView,
  setRawSelectedMemberId,
  setRouteState,
  setAttemptedRoutePath,
  setLedgerLaunchFilter,
  setRestoringOverviewCategoryId,
  setLastSaveNotice,
  setSyncStatus,
  syncRevisionRef,
  setSyncRevision,
  suppressNextPushRef,
  oauthAppliedRemoteRef,
  setAdvisorClients,
  setAdvisorGrantRevoked,
  markMutated,
  recordAudit,
  pushToast,
  tr,
}: {
  state: AppState;
  stateRef: React.MutableRefObject<AppState>;
  authSession: AuthSession | null;
  setAuthSession: React.Dispatch<React.SetStateAction<AuthSession | null>>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  dispatch: React.Dispatch<FinanceAction>;
  getSyncConfig: () => SyncClientConfig;
  selectedMonthRef: React.MutableRefObject<string>;
  setSelectedMonth: React.Dispatch<React.SetStateAction<string>>;
  setRawActiveView: React.Dispatch<React.SetStateAction<ActiveView>>;
  setRawSelectedMemberId: React.Dispatch<React.SetStateAction<string | 'all'>>;
  setRouteState: React.Dispatch<React.SetStateAction<'ok' | 'not-found' | 'restricted'>>;
  setAttemptedRoutePath: React.Dispatch<React.SetStateAction<string | null>>;
  setLedgerLaunchFilter: React.Dispatch<React.SetStateAction<LedgerLaunchFilter | null>>;
  setRestoringOverviewCategoryId: React.Dispatch<React.SetStateAction<string | null>>;
  setLastSaveNotice: React.Dispatch<React.SetStateAction<never | null>> | ((val: null) => void);
  setSyncStatus: React.Dispatch<React.SetStateAction<SyncStatus>>;
  syncRevisionRef: React.MutableRefObject<number>;
  setSyncRevision: React.Dispatch<React.SetStateAction<number>>;
  suppressNextPushRef: React.MutableRefObject<boolean>;
  oauthAppliedRemoteRef: React.MutableRefObject<boolean>;
  setAdvisorClients: React.Dispatch<React.SetStateAction<AdvisorClientSummary[]>>;
  setAdvisorGrantRevoked: React.Dispatch<React.SetStateAction<boolean>>;
  markMutated: () => void;
  recordAudit: (action: string, summary: string, entityType: ActivityEntityType) => void;
  pushToast: (msg: string) => void;
  tr: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}) {
  const [sampleAmulBillAdded, setSampleAmulBillAdded] = useState<boolean>(() =>
    readSampleAmulBillFlag()
  );
  const sampleAmulBillRef = useRef(sampleAmulBillAdded);
  sampleAmulBillRef.current = sampleAmulBillAdded;

  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => !state.settings.pinEnabled);

  const [initialOauthQuery] = useState<ParsedOauthQuery>(() => parseOauthQueryFromLocation());
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState<boolean>(false);
  const [oauthNoticeState, setOauthNoticeState] = useState<{
    type: 'info' | 'error';
    code: string;
  } | null>(null);
  const [pendingPostAuthPlan, setPendingPostAuthPlan] = useState<'plus' | 'advisor' | null>(null);
  const [isOauthOnboardingOpen, setIsOauthOnboardingOpen] = useState<boolean>(false);

  const dismissOauthNotice = useCallback(() => setOauthNoticeState(null), []);
  const setOauthNoticeCode = useCallback((code: string, explicitType?: 'info' | 'error') => {
    const mapped = OAUTH_ERROR_MAP[code] ?? OAUTH_ERROR_MAP.google_oauth_failed;
    setOauthNoticeState({
      type: explicitType ?? mapped.type,
      code,
    });
  }, []);
  const clearPendingPostAuthPlan = useCallback(() => setPendingPostAuthPlan(null), []);
  const dismissOauthOnboarding = useCallback(() => setIsOauthOnboardingOpen(false), []);

  const oauthNotice = useMemo<OauthNotice | null>(() => {
    if (!oauthNoticeState) return null;
    const mapped = OAUTH_ERROR_MAP[oauthNoticeState.code] ?? OAUTH_ERROR_MAP.google_oauth_failed;
    const lang: AppLanguage = state.settings.language === 'gu' ? 'gu' : 'en';
    return {
      type: oauthNoticeState.type,
      code: oauthNoticeState.code,
      message: translate(lang, mapped.key),
    };
  }, [oauthNoticeState, state.settings.language]);

  const applySessionTransition = useCallback(
    (
      session: AuthSession,
      explicitInitialState?: AppState,
      targetView: ActiveView = 'dashboard'
    ) => {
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
      setOauthNoticeState(null);
      oauthAppliedRemoteRef.current = false;
      defaultQueryCache.clear();
      const explicitLang = readCachedLanguage();
      const preservedLang = explicitLang ?? stateRef.current.settings.language ?? 'en';
      const preservedTheme = stateRef.current.settings.theme ?? 'light';
      suppressNextPushRef.current = true;
      setAuthSession(session);
      authSessionRef.current = session;
      setRawSelectedMemberId(session.role === 'dependent' ? session.memberId : 'all');
      setRawActiveView(targetView);
      setSyncStatus('local-only');
      syncRevisionRef.current = 0;
      setSyncRevision(0);

      let nextState = explicitInitialState;
      if (!nextState) {
        nextState = loadSyncBootstrapState(session);
      }
      nextState = {
        ...nextState,
        settings: {
          ...nextState.settings,
          language: explicitLang ?? nextState.settings.language ?? preservedLang,
          theme: preservedTheme,
          ...(session.planTier ? { planTier: session.planTier } : {}),
          ...(session.trialEndsAt ? { trialEndsAt: session.trialEndsAt } : {}),
        },
      };
      dispatch({ type: 'HYDRATE_STATE', payload: nextState });
    },
    [
      authSessionRef,
      dispatch,
      oauthAppliedRemoteRef,
      setAuthSession,
      setRawActiveView,
      setRawSelectedMemberId,
      setSyncRevision,
      setSyncStatus,
      stateRef,
      suppressNextPushRef,
      syncRevisionRef,
    ]
  );

  const signInWithCredentials = useCallback(
    async (email: string, password: string, redirectView?: ActiveView) => {
      const res = await signInAccount({
        email,
        password,
        syncWithServer:
          import.meta.env.MODE !== 'test' && stateRef.current.settings.syncEnabled !== false,
      });
      if (!res.ok || !res.session) {
        return { ok: false, errorKey: res.errorKey ?? 'auth.errInvalidCreds' };
      }
      const target =
        redirectView && res.session.role !== 'dependent' ? redirectView : 'dashboard';
      applySessionTransition(res.session, undefined, target);
      pushToast(tr('toast.signedInAs', { name: res.session.name }));
      return { ok: true };
    },
    [applySessionTransition, pushToast, stateRef, tr]
  );

  const signUpWithAccount = useCallback(
    async (options: {
      name: string;
      email: string;
      password: string;
      role: AccountRole;
      planTier?: PlanTier;
      householdName?: string;
      inviteCode?: string;
      baseCurrency?: CurrencyCode;
      redirectView?: ActiveView;
    }) => {
      const res = await signUpAccount({
        name: options.name,
        email: options.email,
        password: options.password,
        role: options.role,
        householdName: options.householdName,
        planTier: 'free',
        inviteCode: options.inviteCode,
        existingMembers: options.inviteCode ? stateRef.current.members : [],
        syncWithServer:
          import.meta.env.MODE !== 'test' && stateRef.current.settings.syncEnabled !== false,
      });
      if (!res.ok || !res.session) {
        return { ok: false, errorKey: res.errorKey ?? 'auth.errInvalidFields' };
      }
      const lang = stateRef.current.settings.language ?? 'en';
      let starter: AppState | undefined;
      if (res.joinedExistingHousehold) {
        const base = loadSyncBootstrapState(res.session);
        starter = res.newMember
          ? {
              ...base,
              members: [...base.members.filter((m) => m.id !== res.newMember!.id), res.newMember],
            }
          : base;
      } else {
        const cleanSeed = createCleanHouseholdSeed({
          memberId: res.session.memberId,
          name: res.session.name,
          role: res.session.role,
          avatar: res.session.avatar,
          householdName: options.householdName?.trim() || res.session.householdName,
          planTier: res.session.planTier ?? 'free',
          language: lang,
          baseCurrency: options.baseCurrency,
        });
        starter = {
          ...cleanSeed,
          settings: {
            ...cleanSeed.settings,
            privacyMode: stateRef.current.settings.privacyMode,
          },
        };
      }
      const target =
        options.redirectView && res.session.role !== 'dependent'
          ? options.redirectView
          : 'dashboard';
      applySessionTransition(res.session, starter, target);
      const hhId = res.session.householdId || 'default';
      void saveAppStateToRepo(starter, hhId);
      pushToast(tr('toast.accountCreated', { name: res.session.name }));
      return { ok: true };
    },
    [applySessionTransition, pushToast, stateRef, tr]
  );

  const enterGuestDemo = useCallback(
    (presetIndex = 0) => {
      const session = createGuestDemoSession(presetIndex);
      applySessionTransition(session, createSeedState());
    },
    [applySessionTransition]
  );

  const enterSampleMonthDemo = useCallback(
    (targetView: ActiveView = 'dashboard', monthKey?: string, initialCategoryId?: string | null) => {
      const lang = readCachedLanguage() ?? stateRef.current.settings.language ?? 'en';
      const privacy = stateRef.current.settings.privacyMode;
      const targetMonth = monthKey ?? todayISO().slice(0, 7);
      const session = createIndianSampleSession();
      const sampleState = getEffectiveIndianSampleState(
        lang,
        sampleAmulBillRef.current,
        targetMonth
      );
      sampleState.settings.privacyMode = privacy;
      getIndianSampleReceipts().forEach((rec) => {
        void saveReceiptRecord(rec);
      });
      setLastSaveNotice(null);
      setLedgerLaunchFilter(null);
      setRouteState('ok');
      setAttemptedRoutePath(null);
      setSelectedMonth(targetMonth);
      applySessionTransition(session, sampleState, targetView);
      setRestoringOverviewCategoryId(initialCategoryId ?? null);
    },
    [
      applySessionTransition,
      setAttemptedRoutePath,
      setLastSaveNotice,
      setLedgerLaunchFilter,
      setRestoringOverviewCategoryId,
      setRouteState,
      setSelectedMonth,
      stateRef,
    ]
  );

  const addSampleAmulBill = useCallback(() => {
    writeSampleAmulBillFlag(true);
    sampleAmulBillRef.current = true;
    setSampleAmulBillAdded(true);
    if (authSessionRef.current?.isSampleHousehold) {
      const updated = applySampleAmulOverlay(stateRef.current, true, selectedMonthRef.current);
      dispatch({ type: 'RESTORE_STATE', payload: updated });
    }
  }, [authSessionRef, dispatch, selectedMonthRef, stateRef]);

  const resetSampleDemo = useCallback(() => {
    writeSampleAmulBillFlag(false);
    sampleAmulBillRef.current = false;
    setSampleAmulBillAdded(false);
    if (authSessionRef.current?.isSampleHousehold) {
      const lang = readCachedLanguage() ?? stateRef.current.settings.language ?? 'en';
      const privacy = stateRef.current.settings.privacyMode;
      const resetState = getEffectiveIndianSampleState(lang, false, selectedMonthRef.current);
      resetState.settings.privacyMode = privacy;
      dispatch({ type: 'RESTORE_STATE', payload: resetState });
    }
  }, [authSessionRef, dispatch, selectedMonthRef, stateRef]);

  const leaveSampleToSignup = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/signup');
      }
    } catch {
      // ignore
    }
    persistAuthSession(null);
    setAuthSession(null);
    authSessionRef.current = null;
    defaultQueryCache.clear();
    setLastSaveNotice(null);
    setLedgerLaunchFilter(null);
    setRestoringOverviewCategoryId(null);
    setRouteState('ok');
    setAttemptedRoutePath(null);
    setPendingPostAuthPlan(null);
    setIsOauthOnboardingOpen(false);
    setSyncStatus('local-only');
    setRawActiveView('dashboard');
  }, [
    authSessionRef,
    setAttemptedRoutePath,
    setAuthSession,
    setLastSaveNotice,
    setLedgerLaunchFilter,
    setRawActiveView,
    setRestoringOverviewCategoryId,
    setRouteState,
    setSyncStatus,
  ]);

  const signOut = useCallback(() => {
    const currentSess = authSessionRef.current;
    const token = currentSess?.token;
    if (import.meta.env.MODE !== 'test') {
      void logoutFromServer(token);
    }
    // Scrub cached financial ledger & receipt vault on sign-out for real accounts (shared-device privacy)
    if (currentSess && !currentSess.isDemo) {
      const hhId = currentSess.householdId || 'default';
      void deleteAppStateFromRepo(hhId).catch(() => {});
      void clearAllReceiptRecords().catch(() => {});
      if (import.meta.env.MODE !== 'test') {
        clearRegisteredUsersCache();
      }
      dispatch({ type: 'CLEAR_ALL_DATA' });
    }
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
    persistAuthSession(null);
    setAuthSession(null);
    authSessionRef.current = null;
    defaultQueryCache.clear();
    setLastSaveNotice(null);
    setLedgerLaunchFilter(null);
    setRestoringOverviewCategoryId(null);
    setRouteState('ok');
    setAttemptedRoutePath(null);
    setPendingPostAuthPlan(null);
    setIsOauthOnboardingOpen(false);
    setSyncStatus('local-only');
    setRawActiveView('dashboard');
  }, [
    authSessionRef,
    dispatch,
    setAttemptedRoutePath,
    setAuthSession,
    setLastSaveNotice,
    setLedgerLaunchFilter,
    setRawActiveView,
    setRestoringOverviewCategoryId,
    setRouteState,
    setSyncStatus,
  ]);

  const deleteHouseholdAccount = useCallback(async (): Promise<boolean> => {
    const sess = authSessionRef.current;
    if (!sess) return false;
    const hhId = sess.householdId || 'default';
    if (import.meta.env.MODE !== 'test' && !sess.isDemo) {
      const serverDeleted = await deleteAccountFromServer(sess.token);
      if (!serverDeleted) {
        pushToast(tr('toast.syncOffline'));
        return false;
      }
    }
    await deleteAppStateFromRepo(hhId);
    await clearAllReceiptRecords().catch(() => {});
    clearRegisteredUsersCache();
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
    persistAuthSession(null);
    setAuthSession(null);
    authSessionRef.current = null;
    defaultQueryCache.clear();
    setPendingPostAuthPlan(null);
    setIsOauthOnboardingOpen(false);
    setSyncStatus('local-only');
    setRawActiveView('dashboard');
    return true;
  }, [authSessionRef, pushToast, setAuthSession, setRawActiveView, setSyncStatus, tr]);

  const refreshSessionFromServer = useCallback(async () => {
    if (import.meta.env.MODE === 'test') return;
    const status = await fetchAuthStatus(getSyncConfig());
    if (status) {
      setGoogleOAuthEnabled(Boolean(status.googleOAuthConfigured));
    }
    const serverSess = status?.session ?? null;
    if (serverSess) {
      persistAuthSession(serverSess);
      setAuthSession(serverSess);
      if (serverSess.planTier) {
        dispatch({
          type: 'UPDATE_SETTINGS',
          patch: {
            planTier: serverSess.planTier,
            trialEndsAt: serverSess.trialEndsAt,
          },
        });
      }
      if (serverSess.role === 'advisor' && !serverSess.isDemo) {
        const clients = await listAdvisorClients(getSyncConfig());
        if (clients) {
          setAdvisorClients(clients);
          setAdvisorGrantRevoked(!clients.some((c) => c.householdId === serverSess.householdId));
        }
      } else {
        setAdvisorClients([]);
        setAdvisorGrantRevoked(false);
      }
    }
  }, [dispatch, getSyncConfig, setAdvisorClients, setAdvisorGrantRevoked, setAuthSession]);

  const lockApp = useCallback(() => {
    if (stateRef.current.settings.pinEnabled) setIsUnlocked(false);
  }, [stateRef]);

  const unlockApp = useCallback(
    async (pin: string): Promise<boolean> => {
      const ok = await verifyPinAgainstSettings(pin, stateRef.current.settings);
      if (ok) {
        setIsUnlocked(true);
        return true;
      }
      return false;
    },
    [stateRef]
  );

  const setHouseholdPin = useCallback(
    async (newPin: string): Promise<void> => {
      markMutated();
      const { pinHash, pinSalt } = await createPinCredentials(newPin);
      dispatch({ type: 'SET_PIN_CREDS', pinHash, pinSalt });
      recordAudit('security', tr('audit.pinUpdated'), 'settings');
      pushToast(tr('toast.pinUpdated'));
    },
    [dispatch, markMutated, pushToast, recordAudit, tr]
  );

  const disableHouseholdPin = useCallback(() => {
    markMutated();
    dispatch({ type: 'DISABLE_PIN' });
    recordAudit('security', tr('audit.pinDisabled'), 'settings');
    pushToast(tr('toast.pinDisabled'));
  }, [dispatch, markMutated, pushToast, recordAudit, tr]);

  return {
    authSession,
    sampleAmulBillAdded,
    isUnlocked,
    setIsUnlocked,
    initialOauthQuery,
    googleOAuthEnabled,
    setGoogleOAuthEnabled,
    oauthNotice,
    dismissOauthNotice,
    setOauthNoticeCode,
    pendingPostAuthPlan,
    setPendingPostAuthPlan,
    clearPendingPostAuthPlan,
    isOauthOnboardingOpen,
    setIsOauthOnboardingOpen,
    dismissOauthOnboarding,
    applySessionTransition,
    signInWithCredentials,
    signUpWithAccount,
    enterGuestDemo,
    enterSampleMonthDemo,
    addSampleAmulBill,
    resetSampleDemo,
    leaveSampleToSignup,
    signOut,
    deleteHouseholdAccount,
    refreshSessionFromServer,
    lockApp,
    unlockApp,
    setHouseholdPin,
    disableHouseholdPin,
  };
}
