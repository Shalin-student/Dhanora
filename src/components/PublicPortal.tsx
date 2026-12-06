import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Lock,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { MemberRole, PlanTier, PublicLegalPage } from '../types/finance';
import { CalculatorsFireView } from '../pages/CalculatorsFireView';
import { PricingView } from '../pages/PricingView';
import { LegalPagesView } from '../pages/LegalPagesView';
import { AuthPages, type AuthScreenMode } from './AuthPages';
import { HeroProductPreview } from './HeroProductPreview';
import { BrandLogoButton, BrandMark, BrandWordmark } from './BrandMark';
import { LanguageToggle } from './LanguageToggle';
import { RouteRecoveryView } from './RouteRecoveryView';
import { useI18n } from '../i18n/useI18n';
import { INDIAN_SAMPLE_GROCERIES_CAT_ID } from '../data/indianSampleSeed';
import { getEffectiveIndianSampleState } from '../data/sampleOverlay';
import { computeCategorySpending, computeMonthlySummary, todayISO } from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { getRoleCapabilities } from '../utils/permissions';
import { compareIndianTaxRegimes } from '../utils/planners';
import { parsePublicLocation } from '../utils/routes';

function resolveInitialPublicRoute() {
  if (typeof window === 'undefined') {
    return parsePublicLocation('/', '');
  }
  return parsePublicLocation(window.location.pathname, window.location.search);
}

function syncBrowserPath(nextPath: string) {
  try {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  } catch {
    // ignore in restricted environments
  }
}

export const PublicPortal: React.FC = () => {
  const {
    state,
    selectedMonth,
    enterGuestDemo,
    enterSampleMonthDemo,
    sampleAmulBillAdded,
    addSampleAmulBill,
    resetSampleDemo,
    updateSettings,
    canInstallPwa,
    triggerInstallPwa,
    oauthNotice,
    dismissOauthNotice,
  } = useFinance();
  const { t, language } = useI18n();
  const isDark = state.settings.theme === 'dark';
  const privacyMode = state.settings.privacyMode;

  const initial = resolveInitialPublicRoute();
  const [route, setRoute] = useState<'landing' | 'auth' | 'legal' | 'not-found' | 'auth-required'>(
    initial.route
  );
  const [attemptedPath, setAttemptedPath] = useState<string | undefined>(initial.attemptedPath);
  const [authMode, setAuthMode] = useState<AuthScreenMode>(initial.authMode);
  const [legalPage, setLegalPage] = useState<PublicLegalPage>(initial.legalPage);
  const [initialInviteCode] = useState<string | undefined>(initial.inviteCode);
  const [initialResetToken] = useState<string | undefined>(initial.resetToken);
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>('free');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Demonstration 2 state: verified product role selector
  const [demoRole, setDemoRole] = useState<MemberRole>('partner');
  // Demonstration 3 state: assumption slider in FY 2026-27 Tax Regime comparison
  const [demoExemptions, setDemoExemptions] = useState(150000);

  const sampleState = useMemo(
    () => getEffectiveIndianSampleState(language, sampleAmulBillAdded),
    [language, sampleAmulBillAdded]
  );
  const sampleMonth = useMemo(() => {
    const check = computeMonthlySummary(sampleState.transactions, selectedMonth);
    return check.income > 0 || check.expense > 0 ? selectedMonth : todayISO().slice(0, 7);
  }, [sampleState.transactions, selectedMonth]);

  const baseSummary = useMemo(
    () => computeMonthlySummary(sampleState.transactions, sampleMonth),
    [sampleState.transactions, sampleMonth]
  );
  const baseGroceriesSpent = useMemo(() => {
    const match = computeCategorySpending(
      sampleState.transactions,
      sampleState.categories,
      sampleMonth,
      'expense'
    ).find((c) => c.category.id === INDIAN_SAMPLE_GROCERIES_CAT_ID);
    return match?.spent ?? 9250;
  }, [sampleState.transactions, sampleState.categories, sampleMonth]);

  const demoGroceriesTotal = baseGroceriesSpent;
  const demoMonthlyOut = baseSummary.expense;
  const demoRemaining = baseSummary.income - demoMonthlyOut;

  const roleCap = useMemo(() => getRoleCapabilities(demoRole), [demoRole]);
  const roleChecklist = useMemo(() => {
    const isGu = language === 'gu';
    return [
      {
        label: isGu ? 'સંયુક્ત માસિક આવક અને બજેટ' : 'Shared monthly income & budgets',
        allowed: roleCap.canViewAllMembers && roleCap.canManageBudgetsAndBills,
      },
      {
        label: isGu ? 'વ્યવહારો ઉમેરો / સુધારો' : 'Add & categorize entries',
        allowed: roleCap.role !== 'advisor',
      },
      {
        label: isGu ? 'કર અને FIRE રિપોર્ટ્સ' : 'Reports, tax & FIRE planners',
        allowed: roleCap.allowedViews.includes('reports'),
      },
      {
        label: isGu ? 'નોમિની અને કટોકટી સલામતી નોંધ' : 'Nominee & emergency safety notes',
        allowed: roleCap.allowedViews.includes('safety'),
      },
    ];
  }, [roleCap, language]);

  const taxDemoResult = useMemo(() => {
    const deduction80C = Math.min(150000, demoExemptions);
    const remainingDed = Math.max(0, demoExemptions - deduction80C);
    const deduction80D = Math.min(50000, remainingDed);
    const homeLoanInterest24B = Math.max(0, remainingDed - deduction80D);
    return compareIndianTaxRegimes({
      annualGrossIncome: 1500000,
      deduction80C,
      deduction80D,
      hraExemption: 0,
      homeLoanInterest24B,
      nps80CCD1B: 0,
      isSalaried: true,
    });
  }, [demoExemptions]);

  useEffect(() => {
    if (initial.scrollSection && typeof document !== 'undefined') {
      const target = document.getElementById(initial.scrollSection);
      target?.scrollIntoView?.({ behavior: 'smooth' });
    }
  }, [initial.scrollSection]);

  useEffect(() => {
    const onPop = () => {
      const next = resolveInitialPublicRoute();
      setRoute(next.route);
      setAttemptedPath(next.attemptedPath);
      setAuthMode(next.authMode);
      setLegalPage(next.legalPage);
      setMobileMenuOpen(false);
      if (next.scrollSection && typeof document !== 'undefined') {
        setTimeout(() => {
          document.getElementById(next.scrollSection!)?.scrollIntoView?.({ behavior: 'smooth' });
        }, 50);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openAuth = (mode: AuthScreenMode, plan: PlanTier = 'free') => {
    setMobileMenuOpen(false);
    setAuthMode(mode);
    setSelectedPlan(plan);
    setRoute('auth');
    syncBrowserPath(mode === 'signup' ? '/signup' : '/signin');
  };

  const openLegal = (page: PublicLegalPage) => {
    setMobileMenuOpen(false);
    setLegalPage(page);
    setRoute('legal');
    syncBrowserPath(`/${page}`);
  };

  const backHome = () => {
    setMobileMenuOpen(false);
    setRoute('landing');
    syncBrowserPath('/');
  };

  if (route === 'auth') {
    return (
      <AuthPages
        initialMode={authMode}
        initialPlan={selectedPlan}
        initialInviteCode={initialInviteCode}
        initialResetToken={initialResetToken}
        onBackHome={backHome}
        onOpenLegal={openLegal}
      />
    );
  }

  if (route === 'legal') {
    return (
      <LegalPagesView
        activePage={legalPage}
        onSelectPage={openLegal}
        onBackHome={backHome}
        onOpenAuth={(m) => openAuth(m)}
      />
    );
  }

  if (route === 'auth-required') {
    return (
      <RouteRecoveryView
        mode="auth-required"
        attemptedPath={attemptedPath}
        onPrimaryAction={() => openAuth('signin')}
        primaryLabel={t('pub.signInBtn')}
        onSecondaryAction={() => enterSampleMonthDemo('dashboard', sampleMonth)}
        secondaryLabel={t('pub.ctaSampleFamily')}
        onBrandClick={backHome}
      />
    );
  }

  if (route === 'not-found') {
    return (
      <RouteRecoveryView
        mode="not-found"
        attemptedPath={attemptedPath}
        onPrimaryAction={() => enterSampleMonthDemo('dashboard', sampleMonth)}
        primaryLabel={t('pub.ctaSampleFamily')}
        onSecondaryAction={backHome}
        secondaryLabel={t('route.goHome')}
        onBrandClick={backHome}
      />
    );
  }

  const faqs = [
    { q: t('pub.faq1Q'), a: t('pub.faq1A') },
    { q: t('pub.faq2Q'), a: t('pub.faq2A') },
    { q: t('pub.faq3Q'), a: t('pub.faq3A') },
    { q: t('pub.faq4Q'), a: t('pub.faq4A') },
    { q: t('pub.faq5Q'), a: t('pub.faq5A') },
  ];

  const isGu = language === 'gu';

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f7f4ee] text-[#18201d] dark:bg-[#0d1412] dark:text-[#f2f5f3]">
      {/* Sticky Header — Keep brand, language toggle (EN/ગુજ), and Sign in reachable on every phone width */}
      <header className="sticky top-0 z-40 border-b border-[#18201d]/10 bg-[#f7f4ee]/95 backdrop-blur-md dark:border-[#2a3b35] dark:bg-[#0d1412]/95">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-1 px-2 py-2 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
          <BrandLogoButton
            size="sm"
            subtitle={t('pub.brandTagline')}
            subtitleClassName="hidden md:block"
            ariaLabel={t('brand.name')}
            onClick={() => {
              backHome();
              if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />

          <nav className="hidden items-center gap-6 text-xs font-semibold text-[#4a544f] lg:flex dark:text-[#b7c4be]">
            <a href="#demos" className="transition hover:text-[#003527] dark:hover:text-[#b0f0d6]">
              {isGu ? 'ઉદાહરણો' : 'Examples'}
            </a>
            <a href="#calculators" className="transition hover:text-[#003527] dark:hover:text-[#b0f0d6]">
              {t('pub.navCalculators')}
            </a>
            <a href="#pricing" className="transition hover:text-[#003527] dark:hover:text-[#b0f0d6]">
              {t('pub.navPricing')}
            </a>
            <a href="#faq" className="transition hover:text-[#003527] dark:hover:text-[#b0f0d6]">
              {t('pub.navFaq')}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
              className="hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#d7cfc2] bg-white text-[#4a544f] hover:bg-[#f2ede3] sm:inline-flex dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              aria-label={t('a11y.darkToggle')}
            >
              {isDark ? <Sun className="h-4 w-4 text-[#fe932c]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signin')}
              className="wdw-btn-secondary hidden min-h-[40px] items-center whitespace-nowrap px-2 text-[11px] font-semibold min-[390px]:inline-flex sm:px-3.5 sm:text-xs"
            >
              {t('pub.signInBtn')}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signup', 'free')}
              className="wdw-btn-primary hidden min-h-[40px] items-center whitespace-nowrap px-3.5 text-xs font-bold md:inline-flex"
            >
              {t('pub.createAccountBtn')}
            </button>
            <button
              type="button"
              aria-label={t('pub.navMenuAria')}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#d7cfc2] bg-white text-[#18201d] lg:hidden dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#f2f5f3]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#18201d]/10 bg-[#fdfbf7] px-4 py-3 lg:hidden dark:border-[#2a3b35] dark:bg-[#121c19]">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-1">
              <a
                href="#demos"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              >
                {isGu ? 'ઉદાહરણો' : 'Examples'}
              </a>
              <a
                href="#calculators"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              >
                {t('pub.navCalculators')}
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              >
                {t('pub.navPricing')}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              >
                {t('pub.navFaq')}
              </a>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#18201d]/10 pt-2 dark:border-[#2a3b35]">
                <button
                  type="button"
                  onClick={() => openAuth('signin')}
                  className="wdw-btn-secondary inline-flex min-h-[44px] items-center px-3 text-xs font-semibold min-[390px]:hidden"
                >
                  {t('pub.signInBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
                  className="wdw-btn-secondary inline-flex min-h-[44px] items-center gap-2 px-3 text-xs font-semibold"
                >
                  {isDark ? <Sun className="h-4 w-4 text-[#fe932c]" /> : <Moon className="h-4 w-4" />}
                  <span>{t('a11y.darkToggle')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('signup', 'free')}
                  className="wdw-btn-primary flex min-h-[44px] flex-1 items-center justify-center px-3 text-xs font-bold"
                >
                  {t('pub.createAccountBtn')}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {oauthNotice && (
        <div className="mx-auto max-w-[1280px] px-4 pt-4 sm:px-6 lg:px-8">
          <div
            role={oauthNotice.type === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xs ${
              oauthNotice.type === 'error'
                ? 'border-[#ba1a1a]/30 bg-[#ffdad6] text-[#93000a]'
                : 'border-[#FCD34D] bg-[#FEF3C7] text-[#904d00]'
            }`}
          >
            <span className="leading-relaxed">{oauthNotice.message}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuth('signin')}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-current/20 bg-white/70 px-3 text-xs font-bold hover:bg-white"
              >
                {t('pub.signInBtn')}
              </button>
              <button
                type="button"
                onClick={dismissOauthNotice}
                aria-label={t('auth.dismissNoticeAria')}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Focused Editorial Hero + Working INR Household Monthly Statement Excerpt */}
      <section className="border-b border-[#18201d]/10 bg-[#f7f4ee] pt-8 pb-12 sm:pt-14 sm:pb-18 dark:border-[#2a3b35] dark:bg-[#0d1412]">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Hero Text & Single Primary CTA + Secondary Create Account */}
            <div className="lg:col-span-5 lg:pt-6">
              <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-[#003527] dark:text-[#8fd3bb]">
                <span className="h-2 w-2 rounded-full bg-[#d97706]" aria-hidden="true" />
                <span>
                  {isGu
                    ? 'ભારતીય પરિવારો માટે દ્વિભાષી હિસાબવહી · EN / ગુજ'
                    : 'Bilingual household account book · EN / ગુજ'}
                </span>
              </div>

              <h1 className="font-editorial text-[34px] leading-[1.1] font-semibold tracking-[-0.025em] text-[#003527] sm:text-[48px] dark:text-[#f2f5f3]">
                {t('pub.heroTitle')}
              </h1>

              <p className="mt-4 max-w-[460px] text-[16px] leading-[1.65] text-[#4a544f] sm:text-[17px] dark:text-[#b7c4be]">
                {t('pub.heroSub')}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => enterSampleMonthDemo('dashboard', sampleMonth)}
                  className="wdw-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold shadow-xs"
                >
                  <span>{t('pub.ctaSampleFamily')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => openAuth('signup', 'free')}
                  className="wdw-btn-secondary inline-flex min-h-[46px] items-center justify-center px-4 py-2.5 text-sm font-semibold"
                >
                  {t('pub.createAccountBtn')}
                </button>
              </div>

              <p className="mt-3.5 text-xs font-medium text-[#6c7570] dark:text-[#8d9c95]">
                {t('pub.heroRiskReversal')}
              </p>
            </div>

            {/* Working Sample Monthly Statement Excerpt */}
            <div className="lg:col-span-7">
              <HeroProductPreview
                onExploreSampleMonth={(mKey) => enterSampleMonthDemo('dashboard', mKey)}
              />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1280px] space-y-16 px-4 py-12 sm:px-6 lg:px-8 sm:py-16">
        {/* Three Everyday Demonstrations with Working Destinations */}
        <section id="demos" className="space-y-6">
          <div className="max-w-[700px]">
            <h2 className="text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.demoSectionTitle')}
            </h2>
            <p className="mt-1.5 text-[15px] text-[#404944] dark:text-[#bfc9c3]">
              {t('pub.demoSectionSub')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Demo 1: Follow one expense from entry to monthly total */}
            <article className="wdw-card flex flex-col justify-between p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#003527] dark:text-[#b0f0d6]">
                    {t('pub.demo1Eyebrow')}
                  </span>
                  {/* Bespoke lightweight account-book & receipt slip SVG */}
                  <svg
                    width="36"
                    height="28"
                    viewBox="0 0 36 28"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0 text-[#003527] dark:text-[#80bea6]"
                  >
                    <rect x="2" y="3" width="22" height="22" rx="3" stroke="currentColor" strokeWidth="1.5" fill="#FBF9F4" />
                    <line x1="6" y1="9" x2="20" y2="9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="6" y1="14" x2="17" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <rect x="17" y="10" width="16" height="14" rx="2.5" stroke="#D97706" strokeWidth="1.5" fill="#FEF3C7" />
                    <line x1="21" y1="16" x2="29" y2="16" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="21" y1="20" x2="26" y2="20" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>

                <h3 className="mt-2 text-base font-bold text-[#18201d] dark:text-white">
                  {t('pub.demo1Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
                  {t('pub.demo1Desc')}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={resetSampleDemo}
                    aria-pressed={!sampleAmulBillAdded}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      !sampleAmulBillAdded
                        ? 'wdw-marigold-active'
                        : 'border border-[#18201d]/15 bg-white text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
                    }`}
                  >
                    {t('pub.demo1BeforeBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={addSampleAmulBill}
                    aria-pressed={sampleAmulBillAdded}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      sampleAmulBillAdded
                        ? 'wdw-marigold-active'
                        : 'border border-[#18201d]/15 bg-white text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
                    }`}
                  >
                    {sampleAmulBillAdded ? <RotateCcw className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    <span>{t('pub.demo1AfterBtn')}</span>
                  </button>
                </div>

                <div className="mt-3.5 space-y-2 rounded-xl border border-[#18201d]/10 bg-[#fbf9f4] p-3 text-xs dark:border-[#24342f] dark:bg-[#121c19]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#404944] dark:text-[#bfc9c3]">
                      {isGu ? 'કરિયાણું અને રાશન' : 'Groceries'}
                    </span>
                    <span
                      className={`font-numeric text-right font-bold text-[#18201d] dark:text-white ${
                        sampleAmulBillAdded ? 'wdw-total-pulse rounded px-1' : ''
                      }`}
                    >
                      {formatMoney(demoGroceriesTotal, 'INR', privacyMode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#404944] dark:text-[#bfc9c3]">
                      {t('pub.statementMoneyOut')}
                    </span>
                    <span
                      className={`font-numeric text-right font-semibold text-[#18201d] dark:text-white ${
                        sampleAmulBillAdded ? 'wdw-total-pulse rounded px-1' : ''
                      }`}
                    >
                      {formatMoney(demoMonthlyOut, 'INR', privacyMode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#18201d]/10 pt-2 dark:border-[#24342f]">
                    <span className="font-semibold text-[#003527] dark:text-[#b0f0d6]">
                      {t('pub.statementRemaining')}
                    </span>
                    <span
                      className={`font-numeric text-right font-bold text-[#003527] dark:text-[#b0f0d6] ${
                        sampleAmulBillAdded ? 'wdw-total-pulse rounded px-1' : ''
                      }`}
                    >
                      +{formatMoney(demoRemaining, 'INR', privacyMode)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  enterSampleMonthDemo('dashboard', sampleMonth, INDIAN_SAMPLE_GROCERIES_CAT_ID)
                }
                className="wdw-btn-quiet mt-4 inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-bold"
              >
                <span>{t('pub.demo1DestBtn')}</span>
              </button>
            </article>

            {/* Demo 2: Real Partner / Dependent / Advisor visibility */}
            <article className="wdw-card flex flex-col justify-between p-5 sm:p-6">
              <div>
                <span className="text-xs font-bold text-[#003527] dark:text-[#b0f0d6]">
                  {t('pub.demo2Eyebrow')}
                </span>
                <h3 className="mt-2 text-base font-bold text-[#18201d] dark:text-white">
                  {t('pub.demo2Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
                  {t('pub.demo2Desc')}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {(['partner', 'dependent', 'advisor'] as const).map((r) => {
                    const active = demoRole === r;
                    const label =
                      r === 'partner'
                        ? isGu
                          ? 'ભાગીદાર (મીરા)'
                          : 'Partner'
                        : r === 'dependent'
                        ? isGu
                          ? 'આશ્રિત (કબીર)'
                          : 'Dependent'
                        : isGu
                        ? 'સલાહકાર (CA)'
                        : 'Advisor';
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setDemoRole(r)}
                        aria-pressed={active}
                        className={`min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'wdw-marigold-active'
                            : 'border border-[#18201d]/15 bg-white text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3.5 rounded-xl border border-[#18201d]/10 bg-[#fbf9f4] p-3 dark:border-[#24342f] dark:bg-[#121c19]">
                  <p className="text-xs leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
                    {demoRole === 'partner'
                      ? t('pub.demoRolePartnerNote')
                      : demoRole === 'dependent'
                      ? t('pub.demoRoleDependentNote')
                      : t('pub.demoRoleAdvisorNote')}
                  </p>
                  <ul className="mt-2.5 space-y-1.5 text-xs">
                    {roleChecklist.map((item) => (
                      <li key={item.label} className="flex items-center gap-2">
                        {item.allowed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#707974]" />
                        )}
                        <span
                          className={
                            item.allowed
                              ? 'font-medium text-[#18201d] dark:text-white'
                              : 'text-[#707974] line-through dark:text-[#8d9791]'
                          }
                        >
                          {item.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openAuth('signin')}
                className="wdw-btn-quiet mt-4 inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-bold"
              >
                <span>{t('pub.demo2DestBtn')}</span>
              </button>
            </article>

            {/* Demo 3: Try an existing planner and see which assumption shifts the outcome */}
            <article className="wdw-card flex flex-col justify-between p-5 sm:p-6">
              <div>
                <span className="text-xs font-bold text-[#003527] dark:text-[#b0f0d6]">
                  {t('pub.demo3Eyebrow')}
                </span>
                <h3 className="mt-2 text-base font-bold text-[#18201d] dark:text-white">
                  {t('pub.demo3Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
                  {t('pub.demo3Desc')}
                </p>

                <div className="mt-4 rounded-xl border border-[#18201d]/10 bg-[#fbf9f4] p-3 text-xs dark:border-[#24342f] dark:bg-[#121c19]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#404944] dark:text-[#bfc9c3]">{t('pub.demo3IncomeLabel')}</span>
                    <span className="font-numeric font-bold text-[#18201d] dark:text-white">
                      {formatMoney(1500000, 'INR', privacyMode)}
                    </span>
                  </div>

                  <label className="mt-3 block font-semibold text-[#18201d] dark:text-white">
                    <div className="flex items-center justify-between">
                      <span>{t('pub.demo3DeductionLabel')}</span>
                      <span className="font-numeric text-[#003527] dark:text-[#b0f0d6]">
                        {formatMoney(demoExemptions, 'INR', privacyMode)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50000}
                      max={400000}
                      step={25000}
                      value={demoExemptions}
                      onChange={(e) => setDemoExemptions(Number(e.target.value))}
                      className="mt-2 w-full accent-[#003527]"
                    />
                  </label>

                  <div className="mt-3 space-y-1.5 border-t border-[#18201d]/10 pt-2.5 dark:border-[#24342f]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#404944] dark:text-[#bfc9c3]">
                        {isGu ? 'નવી વ્યવસ્થા (FY 26-27)' : 'New Tax Regime (FY 26-27)'}
                      </span>
                      <span className="font-numeric font-bold text-[#18201d] dark:text-white">
                        {formatMoney(taxDemoResult.newRegimeTax, 'INR', privacyMode)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#404944] dark:text-[#bfc9c3]">
                        {isGu ? 'જૂની વ્યવસ્થા' : 'Old Tax Regime'}
                      </span>
                      <span className="font-numeric font-bold text-[#18201d] dark:text-white">
                        {formatMoney(taxDemoResult.oldRegimeTax, 'INR', privacyMode)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 font-semibold text-[#78350F] dark:bg-[#904d00]/30 dark:text-[#fde68a]">
                      {taxDemoResult.recommended === 'new'
                        ? isGu
                          ? `નવો ટેક્સ ${formatMoney(taxDemoResult.savings, 'INR', privacyMode)} બચાવે છે`
                          : `New Regime saves ${formatMoney(taxDemoResult.savings, 'INR', privacyMode)}`
                        : taxDemoResult.recommended === 'old'
                        ? isGu
                          ? `જૂનો ટેક્સ ${formatMoney(taxDemoResult.savings, 'INR', privacyMode)} બચાવે છે`
                          : `Old Regime saves ${formatMoney(taxDemoResult.savings, 'INR', privacyMode)}`
                        : isGu
                        ? 'બંને વ્યવસ્થામાં સમાન ટેક્સ'
                        : 'Both regimes result in equal tax'}
                    </div>
                  </div>
                </div>
              </div>

              <a
                href="#calculators"
                className="wdw-btn-quiet mt-4 inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-bold"
              >
                <span>{t('pub.demo3DestBtn')}</span>
              </a>
            </article>
          </div>
        </section>

        {/* Everyday Household Context Moment: Four Questions Behind Every Page */}
        <section
          aria-label={isGu ? 'ધનોરાના ચાર મૂળભૂત સવાલો' : 'Four household questions Dhanora answers'}
          className="wdw-ledger-sheet grid grid-cols-1 items-center gap-6 p-6 sm:p-8 lg:grid-cols-12"
        >
          <div className="lg:col-span-4">
            <figure className="overflow-hidden rounded-xl border border-[#18201d]/10 bg-[#f7f4ee] p-4 dark:border-[#2a3b35] dark:bg-[#15211e]">
              <svg
                viewBox="0 0 320 190"
                role="img"
                aria-label={
                  isGu
                    ? 'ભારતીય પરિવારના ટેબલ પર ખુલ્લી હિસાબવહી, ચાનો કપ અને કરિયાણાની પાવતીનું ચિત્ર'
                    : 'Illustration of an open household account book, tea cup, and grocery receipt slip on a family table'
                }
                className="h-auto w-full"
              >
                <rect x="0" y="0" width="320" height="190" rx="10" fill="#f7f4ee" />
                {/* Open Ledger Book */}
                <rect x="24" y="26" width="188" height="136" rx="8" fill="#fdfbf7" stroke="#003527" strokeWidth="1.8" />
                <line x1="118" y1="26" x2="118" y2="162" stroke="#d7cfc2" strokeWidth="1.5" />
                <rect x="24" y="26" width="188" height="18" rx="4" fill="#003527" />
                <rect x="36" y="32" width="68" height="5" rx="2.5" fill="#b0f0d6" fillOpacity="0.85" />
                {/* Ruled ledger lines */}
                <line x1="36" y1="62" x2="106" y2="62" stroke="#18201d" strokeOpacity="0.22" strokeWidth="1.4" />
                <line x1="36" y1="80" x2="106" y2="80" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <line x1="36" y1="98" x2="106" y2="98" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <line x1="36" y1="116" x2="94" y2="116" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <rect x="128" y="54" width="72" height="22" rx="4" fill="#fef3c7" stroke="#d97706" strokeWidth="1.2" />
                <rect x="138" y="62" width="44" height="6" rx="3" fill="#904d00" fillOpacity="0.7" />
                <line x1="128" y1="92" x2="198" y2="92" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <line x1="128" y1="108" x2="198" y2="108" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <line x1="128" y1="124" x2="180" y2="124" stroke="#18201d" strokeOpacity="0.16" strokeWidth="1.4" />
                <rect x="128" y="139" width="54" height="7" rx="3.5" fill="#003527" />
                {/* Folded Grocery Receipt Slip */}
                <path d="M226 42 H292 V128 L283 122 L274 128 L265 122 L256 128 L247 122 L238 128 L226 122 Z" fill="#ffffff" stroke="#cfc7b8" strokeWidth="1.4" />
                <rect x="236" y="54" width="36" height="5" rx="2.5" fill="#003527" />
                <line x1="236" y1="72" x2="282" y2="72" stroke="#18201d" strokeOpacity="0.2" strokeWidth="1.4" />
                <line x1="236" y1="84" x2="282" y2="84" stroke="#18201d" strokeOpacity="0.2" strokeWidth="1.4" />
                <line x1="236" y1="96" x2="274" y2="96" stroke="#18201d" strokeOpacity="0.2" strokeWidth="1.4" />
                <rect x="246" y="106" width="36" height="6" rx="3" fill="#d97706" />
                {/* Warm Chai Cup Accent */}
                <circle cx="258" cy="154" r="18" fill="#e6dfd2" />
                <circle cx="258" cy="154" r="12" fill="#904d00" fillOpacity="0.82" />
                <circle cx="258" cy="154" r="14" fill="none" stroke="#fdfbf7" strokeWidth="2" />
              </svg>
              <figcaption className="mt-2.5 text-[11px] font-medium text-[#4a544f] dark:text-[#b7c4be]">
                {isGu
                  ? 'દર મહિનાના અંતે ચાના ટેબલ પર પરિવાર સાથે મળીને સમજી શકાય તેવો સ્પષ્ટ હિસાબ.'
                  : 'Designed for the Sunday table check-in — clear enough for every earner and elder in the home.'}
              </figcaption>
            </figure>
          </div>
          <div className="space-y-4 lg:col-span-8">
            <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[28px] dark:text-[#f2f5f3]">
              {isGu
                ? 'દરેક પાનું ફક્ત ચાર જરૂરી સવાલોના જવાબ આપે છે'
                : 'Every screen earns its space around four household questions'}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  num: '01',
                  q: isGu ? 'આ મહિને કેટલી આવક થઈ?' : 'What came in this month?',
                  a: isGu
                    ? 'પગાર, વ્યવસાય અને અન્ય આવક એક જ માસિક સ્ટેટમેન્ટમાં.'
                    : 'Salaries, retainers, and credits grouped in one calm monthly total.',
                },
                {
                  num: '02',
                  q: isGu ? 'પૈસા ક્યાં ખર્ચાયા?' : 'Where did it go?',
                  a: isGu
                    ? 'કોઈ પણ શ્રેણી પર ક્લિક કરો અને તેની નીચેની દરેક પાવતી તરત જુઓ.'
                    : 'Select any spending category to inspect every merchant entry behind it.',
                },
                {
                  num: '03',
                  q: isGu ? 'આગળ શેના પર ધ્યાન આપવું?' : 'What needs our attention next?',
                  a: isGu
                    ? 'આવનારા બિલ, દૈનિક ખર્ચ મર્યાદા અને ટેક્સ બચત અગાઉથી જુઓ.'
                    : 'Upcoming bills, daily safe spend, and tax choices surface before deadlines.',
                },
                {
                  num: '04',
                  q: isGu ? 'પરિવારમાં કોણ શું જોઈ શકે?' : 'Who in the family is allowed to see this?',
                  a: isGu
                    ? 'ભાગીદાર, આશ્રિત અને CA માટે અલગ મર્યાદિત દૃશ્ય અને એક-ક્લિક રકમ ગોપનીયતા.'
                    : 'Scoped access for partners, dependents, and advisors plus instant amount masking.',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className="rounded-xl border border-[#18201d]/10 bg-white p-4 dark:border-[#2a3b35] dark:bg-[#15211e]"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-numeric text-xs font-bold text-[#d97706]">{item.num}</span>
                    <h3 className="text-sm font-bold text-[#18201d] dark:text-white">{item.q}</h3>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4a544f] dark:text-[#b7c4be]">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Calculators Showcase */}
        <section id="calculators" className="space-y-4">
          <div className="max-w-[700px]">
            <h2 className="text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.calcsTitle')}
            </h2>
            <p className="mt-1 text-[15px] text-[#404944] dark:text-[#bfc9c3]">{t('pub.calcsSub')}</p>
          </div>
          <CalculatorsFireView initialTab="tax" embedded />
        </section>

        {/* Commercial Pricing (unchanged ₹1/₹2 pricing structure) */}
        <section id="pricing">
          <PricingView embedded onSelectPlanAuth={(tier) => openAuth('signup', tier)} />
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="mx-auto max-w-[720px] space-y-4">
          <h2 className="text-center text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] dark:text-white">
            {t('pub.faqTitle')}
          </h2>
          <div className="space-y-2.5">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="wdw-card overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#18201d] dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#404944] transition ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#18201d]/10 px-5 py-3.5 text-[14px] leading-relaxed text-[#404944] dark:border-[#24342f] dark:text-[#bfc9c3]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Quiet Single-Cluster Closing Action */}
        <section className="wdw-ledger-sheet p-7 text-center sm:p-10">
          <h2 className="font-display mx-auto max-w-[640px] text-2xl font-extrabold tracking-tight text-[#003527] sm:text-[30px] dark:text-white">
            {t('pub.bottomCtaTitle')}
          </h2>
          <p className="mx-auto mt-2.5 max-w-[540px] text-sm leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
            {t('pub.bottomCtaSub')}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => enterSampleMonthDemo('dashboard', sampleMonth)}
              className="wdw-btn-primary inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-xs"
            >
              <span>{t('pub.ctaSampleFamily')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openAuth('signup', 'free')}
              className="wdw-btn-secondary inline-flex min-h-[46px] items-center rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              {t('pub.createAccountBtn')}
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#18201d]/10 bg-[#f2ede3] py-10 text-xs text-[#4a544f] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#b7c4be]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={t('auth.backHome')}
              onClick={() => {
                backHome();
                if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-1 py-1 text-left transition hover:opacity-90"
            >
              <BrandMark size="sm" />
              <BrandWordmark size="sm" />
            </button>
            <span>— {t('pub.footerDisclaimer')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {canInstallPwa && (
              <button
                type="button"
                onClick={() => void triggerInstallPwa()}
                className="inline-flex min-h-[44px] items-center font-semibold text-[#064E3B] hover:underline dark:text-[#80bea6]"
              >
                {t('layout.installApp')}
              </button>
            )}
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('legal.navPrivacy')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('legal.navTerms')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('refund-policy')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('legal.navRefund')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('contact')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('legal.navContact')}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signin')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('pub.signInBtn')}
            </button>
            <button
              type="button"
              onClick={() => enterGuestDemo(3)}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-[#064E3B] dark:hover:text-[#b0f0d6]"
            >
              {t('pub.tryAdvisorDemo')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
