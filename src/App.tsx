import React, { Suspense, lazy, useState } from 'react';
import { Lock } from 'lucide-react';
import { FinanceProvider, useFinance } from './store/FinanceContext';
import { Layout } from './components/Layout';
import { CommandPalette } from './components/CommandPalette';
import { ToastContainer } from './components/ToastContainer';
import { ReceiptLightboxModal } from './components/ReceiptLightboxModal';
import { LanguageToggle } from './components/LanguageToggle';
import { PublicPortal } from './components/PublicPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteRecoveryView } from './components/RouteRecoveryView';
import { useI18n } from './i18n/useI18n';

const CHUNK_RELOAD_FLAG = 'dhanora_chunk_reloaded_v1';

/**
 * Wraps React.lazy() so stale hashed chunk failures after a deploy trigger
 * one clean reload instead of leaving an open tab stuck on an error screen.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await importer();
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(CHUNK_RELOAD_FLAG);
        }
      } catch {
        // ignore
      }
      return mod;
    } catch (err) {
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_FLAG) === '1';
        if (!alreadyReloaded) {
          sessionStorage.setItem(CHUNK_RELOAD_FLAG, '1');
          window.location.reload();
        }
      }
      throw err;
    }
  });
}

import { DashboardView } from './pages/DashboardView';
import { PricingView } from './pages/PricingView';
import { QuickAddModal } from './components/QuickAddModal';

const CalculatorsFireView = lazyWithRetry(() =>
  import('./pages/CalculatorsFireView').then((m) => ({ default: m.CalculatorsFireView }))
);
const StarterTemplatesModal = lazyWithRetry(() =>
  import('./components/StarterTemplatesModal').then((m) => ({ default: m.StarterTemplatesModal }))
);
const TransactionsView = lazyWithRetry(() =>
  import('./pages/TransactionsView').then((m) => ({ default: m.TransactionsView }))
);
const MonthlyReviewView = lazyWithRetry(() =>
  import('./pages/MonthlyReviewView').then((m) => ({ default: m.MonthlyReviewView }))
);
const ReceiptsView = lazyWithRetry(() =>
  import('./pages/ReceiptsView').then((m) => ({ default: m.ReceiptsView }))
);
const BudgetsView = lazyWithRetry(() =>
  import('./pages/BudgetsView').then((m) => ({ default: m.BudgetsView }))
);
const BillsView = lazyWithRetry(() =>
  import('./pages/BillsView').then((m) => ({ default: m.BillsView }))
);
const AutomationView = lazyWithRetry(() =>
  import('./pages/AutomationView').then((m) => ({ default: m.AutomationView }))
);
const GoalsDebtsView = lazyWithRetry(() =>
  import('./pages/GoalsDebtsView').then((m) => ({ default: m.GoalsDebtsView }))
);
const AccountsView = lazyWithRetry(() =>
  import('./pages/AccountsView').then((m) => ({ default: m.AccountsView }))
);
const SafetyPackView = lazyWithRetry(() =>
  import('./pages/SafetyPackView').then((m) => ({ default: m.SafetyPackView }))
);
const FamilyView = lazyWithRetry(() =>
  import('./pages/FamilyView').then((m) => ({ default: m.FamilyView }))
);
const ReportsView = lazyWithRetry(() =>
  import('./pages/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazyWithRetry(() =>
  import('./pages/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const DesignSystemWorkbench = lazyWithRetry(() =>
  import('./design-system/DesignSystemWorkbench').then((m) => ({
    default: m.DesignSystemWorkbench,
  }))
);

const ViewLoadingFallback: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="space-y-4 py-4" role="status" aria-label={t('a11y.loadingView')}>
      <div className="h-8 w-64 animate-pulse rounded-xl bg-[#ebe4d7] dark:bg-[#1b2925]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl bg-[#ebe4d7] dark:bg-[#1b2925]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#ebe4d7] dark:bg-[#1b2925]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#ebe4d7] dark:bg-[#1b2925]" />
      </div>
    </div>
  );
};

const PinLockScreen: React.FC = () => {
  const { state, unlockApp } = useFinance();
  const { t, entityText } = useI18n();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    const ok = await unlockApp(pin);
    setVerifying(false);
    if (!ok) {
      setErr(t('lock.incorrect'));
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#f7f4ee] p-4 text-[#18201d] dark:bg-[#0d1412] dark:text-[#f2f5f3]">
      <div className="fixed top-4 right-4">
        <LanguageToggle variant="pill" />
      </div>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="wdw-ledger-sheet wdw-ledger-ruled w-full max-w-sm p-6 text-center sm:p-7"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#003527]/10 text-[#003527] dark:bg-[#064E3B]/45 dark:text-[#b0f0d6]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="font-editorial text-xl font-semibold text-[#003527] dark:text-[#f2f5f3]">
          {entityText(state.settings.householdName)}
        </h1>
        <p className="mt-1 text-xs text-[#4a544f] dark:text-[#b7c4be]">{t('lock.prompt')}</p>

        {err && <p className="mt-3 text-xs font-semibold text-[#b42318] dark:text-[#fda29b]">{err}</p>}

        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setErr('');
          }}
          placeholder={t('lock.placeholder')}
          aria-label={t('lock.ariaInput')}
          className="font-numeric mt-4 min-h-[44px] w-full rounded-lg border border-[#cfc7b8] bg-white px-4 py-2.5 text-center text-lg font-bold tracking-widest text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          autoFocus
        />
        <button
          type="submit"
          disabled={verifying}
          className="wdw-btn-primary mt-4 min-h-[44px] w-full py-2.5 text-sm font-semibold disabled:opacity-60"
        >
          {verifying ? t('lock.verifying') : t('lock.unlock')}
        </button>
      </form>
    </div>
  );
};

const AppContent: React.FC = () => {
  const { authSession, activeView, isUnlocked, routeState, attemptedRoutePath, clearRouteRecovery } =
    useFinance();
  const { t } = useI18n();

  const isDesignSystemRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/design-system' || window.location.pathname === '/storybook');

  if (isDesignSystemRoute) {
    return (
      <div className="min-h-screen bg-[#f7f4ee] text-[#18201d] dark:bg-[#0d1412] dark:text-[#f2f5f3]">
        <Suspense fallback={<ViewLoadingFallback />}>
          <DesignSystemWorkbench
            onBack={() => {
              window.location.assign('/');
            }}
          />
        </Suspense>
      </div>
    );
  }

  if (!authSession) {
    return (
      <>
        <PublicPortal />
        <ToastContainer />
      </>
    );
  }

  if (!isUnlocked) {
    return <PinLockScreen />;
  }

  return (
    <Layout>
      {routeState !== 'ok' ? (
        <RouteRecoveryView
          embedded
          mode={routeState}
          attemptedPath={attemptedRoutePath ?? undefined}
          onPrimaryAction={clearRouteRecovery}
          primaryLabel={t('route.backToOverview')}
        />
      ) : (
        <Suspense fallback={<ViewLoadingFallback />}>
          {activeView === 'dashboard' && <DashboardView />}
          {activeView === 'review' && <MonthlyReviewView />}
          {activeView === 'transactions' && <TransactionsView />}
          {activeView === 'receipts' && <ReceiptsView />}
          {activeView === 'budgets' && <BudgetsView />}
          {activeView === 'bills' && <BillsView />}
          {activeView === 'automation' && <AutomationView />}
          {activeView === 'goals' && <GoalsDebtsView />}
          {activeView === 'accounts' && <AccountsView />}
          {activeView === 'safety' && <SafetyPackView />}
          {activeView === 'calculators' && <CalculatorsFireView />}
          {activeView === 'family' && <FamilyView />}
          {activeView === 'reports' && <ReportsView />}
          {activeView === 'pricing' && <PricingView />}
          {activeView === 'settings' && <SettingsView />}
        </Suspense>
      )}
      <QuickAddModal />
      <Suspense fallback={null}>
        <StarterTemplatesModal />
      </Suspense>
      <CommandPalette />
      <ReceiptLightboxModal />
      <ToastContainer />
    </Layout>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <AppContent />
      </FinanceProvider>
    </ErrorBoundary>
  );
}

export default App;
