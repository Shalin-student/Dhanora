import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ActiveView, AuthSession, FamilyMember } from '../../types/finance';
import { todayISO } from '../../utils/calculations';
import { getRoleCapabilities, isViewAllowedForRole } from '../../utils/permissions';
import {
  buildWorkspaceUrl,
  isUnknownSignedInPath,
  parseWorkspaceLocation,
} from '../../utils/routes';

export interface LedgerReturnContext {
  view: ActiveView;
  month: string;
  memberId: string | 'all';
  categoryId: string | null;
  scrollY: number;
}

export interface LedgerLaunchFilter {
  categoryId?: string;
  accountId?: string;
  returnTo?: LedgerReturnContext;
}

export function useWorkspaceRouter({
  initialAuth,
  authSession,
  activeProfile,
  activeProfileRef,
}: {
  initialAuth: AuthSession | null;
  authSession: AuthSession | null;
  activeProfile: FamilyMember;
  activeProfileRef: React.MutableRefObject<FamilyMember>;
}) {
  const roleCapabilities = useMemo(
    () => getRoleCapabilities(activeProfile.role),
    [activeProfile.role]
  );

  const initialWorkspaceRoute = useMemo(() => {
    if (typeof window === 'undefined' || !initialAuth) return null;
    return parseWorkspaceLocation(window.location.pathname, window.location.search);
  }, [initialAuth]);

  const [routeState, setRouteState] = useState<'ok' | 'not-found' | 'restricted'>(() => {
    if (typeof window === 'undefined' || !initialAuth) return 'ok';
    const ws = parseWorkspaceLocation(window.location.pathname, window.location.search);
    if (ws) {
      if (ws.isUnknownSubpath) return 'not-found';
      if (!isViewAllowedForRole(ws.view, initialAuth.role)) return 'restricted';
      return 'ok';
    }
    return isUnknownSignedInPath(window.location.pathname) ? 'not-found' : 'ok';
  });

  const [attemptedRoutePath, setAttemptedRoutePath] = useState<string | null>(() => {
    if (typeof window === 'undefined' || !initialAuth) return null;
    const ws = parseWorkspaceLocation(window.location.pathname, window.location.search);
    if (ws && (ws.isUnknownSubpath || !isViewAllowedForRole(ws.view, initialAuth.role))) {
      return `${window.location.pathname}${window.location.search}`;
    }
    return isUnknownSignedInPath(window.location.pathname)
      ? `${window.location.pathname}${window.location.search}`
      : null;
  });

  const isApplyingPopstateRef = useRef(false);

  const [activeView, setRawActiveView] = useState<ActiveView>(() => {
    if (
      initialAuth &&
      initialWorkspaceRoute &&
      !initialWorkspaceRoute.isUnknownSubpath &&
      isViewAllowedForRole(initialWorkspaceRoute.view, initialAuth.role)
    ) {
      return initialWorkspaceRoute.view;
    }
    return 'dashboard';
  });

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (initialAuth && initialWorkspaceRoute?.month) {
      return initialWorkspaceRoute.month;
    }
    return todayISO().slice(0, 7);
  });
  const selectedMonthRef = useRef(selectedMonth);
  selectedMonthRef.current = selectedMonth;

  const [rawSelectedMemberId, setRawSelectedMemberId] = useState<string | 'all'>(() => {
    if (authSession?.role === 'dependent') return authSession.memberId;
    if (initialAuth && initialWorkspaceRoute?.memberId) return initialWorkspaceRoute.memberId;
    return 'all';
  });

  const [ledgerLaunchFilter, setLedgerLaunchFilter] = useState<LedgerLaunchFilter | null>(() => {
    if (initialAuth && (initialWorkspaceRoute?.categoryId || initialWorkspaceRoute?.accountId)) {
      return {
        categoryId: initialWorkspaceRoute.categoryId,
        accountId: initialWorkspaceRoute.accountId,
      };
    }
    return null;
  });

  const [restoringOverviewCategoryId, setRestoringOverviewCategoryId] = useState<string | null>(
    null
  );
  const consumeRestoringOverviewCategoryId = useCallback(
    () => setRestoringOverviewCategoryId(null),
    []
  );

  const setActiveView = useCallback(
    (view: ActiveView) => {
      setRouteState('ok');
      setAttemptedRoutePath(null);
      if (isViewAllowedForRole(view, activeProfileRef.current.role)) {
        setRawActiveView(view);
      } else {
        setRawActiveView('dashboard');
      }
    },
    [activeProfileRef]
  );

  const clearRouteRecovery = useCallback(() => {
    setRouteState('ok');
    setAttemptedRoutePath(null);
    setRawActiveView('dashboard');
  }, []);

  const selectedMemberId = roleCapabilities.isDependent ? activeProfile.id : rawSelectedMemberId;

  const setSelectedMemberId = useCallback(
    (id: string | 'all') => {
      if (getRoleCapabilities(activeProfileRef.current.role).isDependent) {
        setRawSelectedMemberId(activeProfileRef.current.id);
      } else {
        setRawSelectedMemberId(id);
      }
    },
    [activeProfileRef]
  );

  const openLedgerForCategory = useCallback(
    (categoryId: string, returnTo: LedgerReturnContext) => {
      setSelectedMonth(returnTo.month);
      setLedgerLaunchFilter({ categoryId, returnTo });
      setRawActiveView('transactions');
    },
    []
  );

  const openLedgerForAccount = useCallback(
    (accountId: string, returnTo: LedgerReturnContext) => {
      setSelectedMonth(returnTo.month);
      setLedgerLaunchFilter({ accountId, returnTo });
      setRawActiveView('transactions');
    },
    []
  );

  const clearLedgerLaunchFilter = useCallback(() => setLedgerLaunchFilter(null), []);

  const returnFromLedgerToOverview = useCallback(() => {
    const ret = ledgerLaunchFilter?.returnTo;
    setLedgerLaunchFilter(null);
    if (ret) {
      setSelectedMonth(ret.month);
      if (!getRoleCapabilities(activeProfileRef.current.role).isDependent) {
        setRawSelectedMemberId(ret.memberId);
      }
      setRestoringOverviewCategoryId(ret.categoryId);
      setRawActiveView(ret.view);
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        requestAnimationFrame(() => window.scrollTo(0, ret.scrollY));
      }
      return;
    }
    setRawActiveView('dashboard');
  }, [activeProfileRef, ledgerLaunchFilter]);

  useEffect(() => {
    if (typeof window === 'undefined' || !authSession || routeState !== 'ok') return;
    if (isApplyingPopstateRef.current) {
      isApplyingPopstateRef.current = false;
      return;
    }
    const targetUrl = buildWorkspaceUrl(activeView, {
      month: selectedMonth,
      memberId: selectedMemberId,
      categoryId: activeView === 'transactions' ? ledgerLaunchFilter?.categoryId ?? null : null,
      accountId: activeView === 'transactions' ? ledgerLaunchFilter?.accountId ?? null : null,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl === targetUrl) return;
    const currentPath = window.location.pathname;
    const targetPath = targetUrl.split('?')[0];
    try {
      if (
        currentPath === '/' ||
        currentPath === '/signin' ||
        currentPath === '/signup' ||
        currentPath === targetPath
      ) {
        window.history.replaceState({ view: activeView }, '', targetUrl);
      } else {
        window.history.pushState({ view: activeView }, '', targetUrl);
      }
    } catch {
      // ignore in restricted environments
    }
  }, [
    authSession,
    routeState,
    activeView,
    selectedMonth,
    selectedMemberId,
    ledgerLaunchFilter?.categoryId,
    ledgerLaunchFilter?.accountId,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !authSession) return;
    const handlePopState = () => {
      const { pathname, search } = window.location;
      const ws = parseWorkspaceLocation(pathname, search);
      if (ws) {
        if (ws.isUnknownSubpath) {
          setRouteState('not-found');
          setAttemptedRoutePath(`${pathname}${search}`);
          return;
        }
        if (!isViewAllowedForRole(ws.view, activeProfileRef.current.role)) {
          setRouteState('restricted');
          setAttemptedRoutePath(`${pathname}${search}`);
          return;
        }
        isApplyingPopstateRef.current = true;
        setRouteState('ok');
        setAttemptedRoutePath(null);
        setRawActiveView(ws.view);
        if (ws.month) setSelectedMonth(ws.month);
        if (!getRoleCapabilities(activeProfileRef.current.role).isDependent) {
          setRawSelectedMemberId(ws.memberId ?? 'all');
        }
        if (ws.view === 'transactions' && (ws.categoryId || ws.accountId)) {
          setLedgerLaunchFilter({ categoryId: ws.categoryId, accountId: ws.accountId });
        } else if (ws.view !== 'transactions') {
          setLedgerLaunchFilter(null);
        }
        return;
      }
      if (isUnknownSignedInPath(pathname)) {
        setRouteState('not-found');
        setAttemptedRoutePath(`${pathname}${search}`);
        return;
      }
      isApplyingPopstateRef.current = true;
      setRouteState('ok');
      setAttemptedRoutePath(null);
      setRawActiveView('dashboard');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeProfileRef, authSession]);

  useEffect(() => {
    if (!isViewAllowedForRole(activeView, activeProfile.role)) {
      setRawActiveView('dashboard');
    }
  }, [activeProfile.role, activeView]);

  return {
    roleCapabilities,
    routeState,
    setRouteState,
    attemptedRoutePath,
    setAttemptedRoutePath,
    activeView,
    setRawActiveView,
    setActiveView,
    clearRouteRecovery,
    selectedMonth,
    setSelectedMonth,
    selectedMonthRef,
    selectedMemberId,
    setRawSelectedMemberId,
    setSelectedMemberId,
    ledgerLaunchFilter,
    setLedgerLaunchFilter,
    openLedgerForCategory,
    openLedgerForAccount,
    clearLedgerLaunchFilter,
    returnFromLedgerToOverview,
    restoringOverviewCategoryId,
    setRestoringOverviewCategoryId,
    consumeRestoringOverviewCategoryId,
  };
}
