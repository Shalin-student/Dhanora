import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Lock,
  Menu,
  Moon,
  Plus,
  Receipt,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { MemberRole, PlanTier, PublicLegalPage } from '../types/finance';
import { PricingView } from '../pages/PricingView';
import { LegalPagesView } from '../pages/LegalPagesView';

const CalculatorsFireView = lazy(() =>
  import('../pages/CalculatorsFireView').then((m) => ({ default: m.CalculatorsFireView }))
);
import { AuthPages, type AuthScreenMode } from './AuthPages';
import { HeroCarousel } from './HeroCarousel';
import { FeatureMarquee, NumberTicker, RevealSection } from './LandingMicroMotion';
import { BrandLogoButton, BrandMark, BrandWordmark } from './BrandMark';
import { LanguageToggle } from './LanguageToggle';
import { RouteRecoveryView } from './RouteRecoveryView';
import { useI18n } from '../i18n/useI18n';
import {
  localizeAccountName,
  localizeCategoryName,
  localizeEntityText,
  localizeMemberName,
  localizeShortDay,
} from '../i18n/localize';
import { INDIAN_SAMPLE_GROCERIES_CAT_ID } from '../data/indianSampleSeed';
import {
  createSampleAmulTransaction,
  getEffectiveIndianSampleState,
  SAMPLE_AMUL_BILL_ID,
} from '../data/sampleOverlay';
import { useModalA11y } from '../hooks/useModalA11y';
import { computeCategorySpending, computeMonthlySummary, todayISO } from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { getRoleCapabilities } from '../utils/permissions';
import { compareIndianTaxRegimes } from '../utils/taxRegime';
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
  const [sampleReceiptOpen, setSampleReceiptOpen] = useState(false);
  const [stillLifeHidden, setStillLifeHidden] = useState(false);
  const [familyPhotoHidden, setFamilyPhotoHidden] = useState(false);
  const receiptTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeSampleReceipt = useCallback(() => {
    setSampleReceiptOpen(false);
    setTimeout(() => receiptTriggerRef.current?.focus(), 0);
  }, []);
  const sampleReceiptModalRef = useModalA11y(sampleReceiptOpen, closeSampleReceipt);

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

  const sampleReceiptTx = useMemo(() => {
    if (sampleAmulBillAdded) {
      return (
        sampleState.transactions.find((tx) => tx.id === SAMPLE_AMUL_BILL_ID) ??
        createSampleAmulTransaction(sampleMonth)
      );
    }
    return createSampleAmulTransaction(sampleMonth);
  }, [sampleAmulBillAdded, sampleState.transactions, sampleMonth]);
  const sampleReceiptCategory = useMemo(
    () => sampleState.categories.find((c) => c.id === sampleReceiptTx.categoryId) ?? null,
    [sampleState.categories, sampleReceiptTx.categoryId]
  );
  const sampleReceiptMember = useMemo(
    () => sampleState.members.find((m) => m.id === sampleReceiptTx.memberId) ?? null,
    [sampleState.members, sampleReceiptTx.memberId]
  );
  const sampleReceiptAccount = useMemo(
    () => sampleState.accounts.find((a) => a.id === sampleReceiptTx.accountId) ?? null,
    [sampleState.accounts, sampleReceiptTx.accountId]
  );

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
    <div className="min-h-screen overflow-x-clip bg-surface text-ink">
      {/* Sticky Header — Keep brand, language toggle (EN/ગુજ), and Sign in reachable on every phone width */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-md">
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

          <nav className="hidden items-center gap-6 text-xs font-semibold text-muted lg:flex">
            <a href="#demos" className="transition hover:text-primary-ink dark:hover:text-accent-ink">
              {isGu ? 'ઉદાહરણો' : 'Examples'}
            </a>
            <a href="#calculators" className="transition hover:text-primary-ink dark:hover:text-accent-ink">
              {t('pub.navCalculators')}
            </a>
            <a href="#pricing" className="transition hover:text-primary-ink dark:hover:text-accent-ink">
              {t('pub.navPricing')}
            </a>
            <a href="#faq" className="transition hover:text-primary-ink dark:hover:text-accent-ink">
              {t('pub.navFaq')}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
              className="hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-line bg-white text-muted hover:bg-surface-low sm:inline-flex dark:bg-card dark:text-ink"
              aria-label={t('a11y.darkToggle')}
            >
              {isDark ? <Sun className="h-4 w-4 text-warn" /> : <Moon className="h-4 w-4" />}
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
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink lg:hidden dark:bg-card"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-line bg-card px-4 py-3 lg:hidden">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-1">
              <a
                href="#demos"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                {isGu ? 'ઉદાહરણો' : 'Examples'}
              </a>
              <a
                href="#calculators"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                {t('pub.navCalculators')}
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                {t('pub.navPricing')}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                {t('pub.navFaq')}
              </a>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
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
                  {isDark ? <Sun className="h-4 w-4 text-warn" /> : <Moon className="h-4 w-4" />}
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
                ? 'border-expense/30 bg-expense-soft text-expense'
                : 'border-warn-line bg-warn-soft text-warn'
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

      {/* Focused Obsidian & Mint Hero + Accessible 5-Slide Interactive Showcase */}
      <section className="dhanora-hero-spotlight border-b border-line bg-surface pt-8 pb-10 sm:pt-14 sm:pb-16">
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Hero Text & Fixed Primary + Secondary CTAs (never jump between slides) */}
            <div className="lg:col-span-5 lg:pt-6">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-line/60 bg-accent-soft px-3 py-1 text-xs font-bold text-accent-ink">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                <span>
                  {isGu
                    ? 'ભારતીય પરિવારો માટે દ્વિભાષી હિસાબવહી · EN / ગુજ'
                    : 'Bilingual household account book · EN / ગુજ'}
                </span>
              </div>

              <h1 className="font-editorial text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em] text-primary-ink sm:text-[48px] dark:text-ink">
                {t('pub.heroTitle')}
              </h1>

              <p className="mt-4 max-w-[460px] text-[16px] leading-[1.65] text-muted sm:text-[17px]">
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

              <p className="mt-3.5 text-xs font-medium text-muted">
                {t('pub.heroRiskReversal')}
              </p>

              {/* Calm Numeric Trust Strip (en-IN NumberTicker) */}
              <div className="mt-6 grid grid-cols-3 gap-2.5 rounded-2xl border border-line bg-card p-3 shadow-2xs">
                <div>
                  <div className="text-base font-extrabold text-ink sm:text-lg">
                    <NumberTicker value={0} prefix="₹" />
                  </div>
                  <div className="text-[11px] font-medium text-muted">
                    {isGu ? 'શરૂઆત મફત' : 'Free forever tier'}
                  </div>
                </div>
                <div className="border-l border-line-subtle pl-2.5">
                  <div className="text-base font-extrabold text-accent-ink sm:text-lg">
                    <NumberTicker value={100} suffix="%" />
                  </div>
                  <div className="text-[11px] font-medium text-muted">
                    {isGu ? 'બેંક પાસવર્ડ વિના' : 'No bank logins'}
                  </div>
                </div>
                <div className="border-l border-line-subtle pl-2.5">
                  <div className="text-base font-extrabold text-ink sm:text-lg">
                    <NumberTicker value={10000} suffix="+" />
                  </div>
                  <div className="text-[11px] font-medium text-muted">
                    {isGu ? 'ઝડપી એન્ટ્રી ક્ષમતા' : 'Fast entry scale'}
                  </div>
                </div>
              </div>
            </div>

            {/* Accessible 5-Slide Hero Carousel (Slide 1 = Live Monthly Statement Preview for Fast LCP) */}
            <div className="lg:col-span-7">
              <HeroCarousel
                onExploreSampleMonth={(mKey) => enterSampleMonthDemo('dashboard', mKey)}
                privacyMode={privacyMode}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Calm Hover-Pausable Workflow Marquee */}
      <FeatureMarquee
        ariaLabel={isGu ? 'ધનોરા મુખ્ય સુવિધાઓ' : 'Dhanora household capabilities'}
        items={
          isGu
            ? [
                'માસિક આવક-જાવક હિસાબવહી',
                'કરિયાણું અને બિલ મર્યાદા',
                'ભાગીદાર · આશ્રિત · CA ભૂમિકા',
                'FY 26-27 જૂનો વિ. નવો ટેક્સ',
                'SIP અને FIRE નિવૃત્તિ આયોજન',
                'નોમિની અને વીમા સુરક્ષા ફાઇલ',
                'ઑફલાઇન-પ્રથમ · કોઈ જાહેરાત નહીં',
              ]
            : [
                'Monthly Family Account Book',
                'Groceries & Household Budgets',
                'Partner · Dependent · CA Roles',
                'FY 26-27 Old vs New Tax Planner',
                'SIP & FIRE Retirement Calculator',
                'Emergency Nominee Safety Pack',
                'Offline-First · Zero Ads · EN / ગુજ',
              ]
        }
      />

      <main className="mx-auto max-w-[1280px] space-y-16 px-4 py-12 sm:px-6 lg:px-8 sm:py-16">
        {/* Three Everyday Demonstrations with Working Destinations */}
        <RevealSection id="demos" className="space-y-6">
          <div className="max-w-[700px]">
            <h2 className="text-2xl font-bold tracking-tight text-primary-ink sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.demoSectionTitle')}
            </h2>
            <p className="mt-1.5 text-[15px] text-muted">
              {t('pub.demoSectionSub')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Demo 1: Follow one expense from entry to monthly total */}
            <article className="wdw-card flex flex-col justify-between p-5 sm:p-6">
              <div className="mb-4 overflow-hidden rounded-xl border border-line bg-surface dark:bg-card">
                {!stillLifeHidden && (
                  <picture>
                    <source srcSet="/images/grocery-receipt-still-life.webp" type="image/webp" />
                    <img
                      src="/images/grocery-receipt-still-life.png"
                      alt={
                        isGu
                          ? 'તાજું કરિયાણું, કાગળની પાવતી અને સ્ટીલના દૂધના વાસણ સાથેની પરિવાર ખાતાવહી'
                          : 'Indian groceries, folded paper receipt, and stainless-steel milk vessel beside a forest-green account book'
                      }
                      width={720}
                      height={480}
                      loading="eager"
                      onError={() => setStillLifeHidden(true)}
                      className="aspect-[3/2] w-full object-cover object-center"
                    />
                  </picture>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary-ink dark:text-accent-ink">
                    {t('pub.demo1Eyebrow')}
                  </span>
                  <button
                    ref={receiptTriggerRef}
                    type="button"
                    onClick={() => setSampleReceiptOpen(true)}
                    className="wdw-btn-quiet inline-flex min-h-[32px] items-center gap-1 px-2 text-[11px] font-bold"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>{isGu ? 'નમૂના પાવતી જુઓ' : 'View sample receipt'}</span>
                  </button>
                </div>

                <h3 className="mt-2 text-base font-bold text-ink dark:text-white">
                  {t('pub.demo1Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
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
                        : 'border border-line bg-white text-muted hover:bg-surface-low dark:bg-card'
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
                        : 'border border-line bg-white text-muted hover:bg-surface-low dark:bg-card'
                    }`}
                  >
                    {sampleAmulBillAdded ? <RotateCcw className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    <span>{t('pub.demo1AfterBtn')}</span>
                  </button>
                </div>

                <div className="mt-3.5 space-y-2 rounded-xl border border-line bg-surface p-3 text-xs dark:border-line-subtle dark:bg-card">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">
                      {isGu ? 'કરિયાણું અને રાશન' : 'Groceries'}
                    </span>
                    <span
                      className={`font-numeric text-right font-bold text-ink dark:text-white ${
                        sampleAmulBillAdded ? 'wdw-total-pulse rounded px-1' : ''
                      }`}
                    >
                      {formatMoney(demoGroceriesTotal, 'INR', privacyMode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">
                      {t('pub.statementMoneyOut')}
                    </span>
                    <span
                      className={`font-numeric text-right font-semibold text-ink dark:text-white ${
                        sampleAmulBillAdded ? 'wdw-total-pulse rounded px-1' : ''
                      }`}
                    >
                      {formatMoney(demoMonthlyOut, 'INR', privacyMode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-2 dark:border-line-subtle">
                    <span className="font-semibold text-primary-ink dark:text-accent-ink">
                      {t('pub.statementRemaining')}
                    </span>
                    <span
                      className={`font-numeric text-right font-bold text-primary-ink dark:text-accent-ink ${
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
                {!familyPhotoHidden && (
                  <div className="mb-4 overflow-hidden rounded-xl border border-line bg-surface dark:bg-card">
                    <picture>
                      <source
                        media="(min-width: 768px)"
                        srcSet="/images/family-gujarat-review-wide.webp"
                        type="image/webp"
                      />
                      <source
                        srcSet="/images/family-gujarat-review-card.webp"
                        type="image/webp"
                      />
                      <img
                        src="/images/family-gujarat-review-card.png"
                        alt={
                          isGu
                            ? 'ગુજરાતી ઘરમાં બે પેઢીના સભ્યો ટેબલ પર કરિયાણાની પાવતી અને પરિવાર ખાતાવહી સાથે મળીને તપાસે છે'
                            : 'Two generations of a Gujarati family reviewing a grocery receipt, dark green notebook, and phone together at the dining table'
                        }
                        width={720}
                        height={540}
                        loading="eager"
                        onError={() => setFamilyPhotoHidden(true)}
                        className="aspect-[4/3] w-full object-cover object-center lg:aspect-[16/10]"
                      />
                    </picture>
                  </div>
                )}
                <span className="text-xs font-bold text-primary-ink dark:text-accent-ink">
                  {t('pub.demo2Eyebrow')}
                </span>
                <h3 className="mt-2 text-base font-bold text-ink dark:text-white">
                  {t('pub.demo2Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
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
                            : 'border border-line bg-white text-muted hover:bg-surface-low dark:bg-card'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3.5 rounded-xl border border-line bg-surface p-3 dark:border-line-subtle dark:bg-card">
                  <p className="text-xs leading-relaxed text-muted">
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
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent-ink" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-muted" />
                        )}
                        <span
                          className={
                            item.allowed
                              ? 'font-medium text-ink dark:text-white'
                              : 'text-muted line-through'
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
                <span className="text-xs font-bold text-primary-ink dark:text-accent-ink">
                  {t('pub.demo3Eyebrow')}
                </span>
                <h3 className="mt-2 text-base font-bold text-ink dark:text-white">
                  {t('pub.demo3Title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {t('pub.demo3Desc')}
                </p>

                <div className="mt-4 rounded-xl border border-line bg-surface p-3 text-xs dark:border-line-subtle dark:bg-card">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">{t('pub.demo3IncomeLabel')}</span>
                    <span className="font-numeric font-bold text-ink dark:text-white">
                      {formatMoney(1500000, 'INR', privacyMode)}
                    </span>
                  </div>

                  <label className="mt-3 block font-semibold text-ink dark:text-white">
                    <div className="flex items-center justify-between">
                      <span>{t('pub.demo3DeductionLabel')}</span>
                      <span className="font-numeric text-primary-ink dark:text-accent-ink">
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
                      className="mt-2 w-full accent-accent"
                    />
                  </label>

                  <div className="mt-3 space-y-1.5 border-t border-line pt-2.5 dark:border-line-subtle">
                    <div className="flex items-center justify-between">
                      <span className="text-muted">
                        {isGu ? 'નવી વ્યવસ્થા (FY 26-27)' : 'New Tax Regime (FY 26-27)'}
                      </span>
                      <span className="font-numeric font-bold text-ink dark:text-white">
                        {formatMoney(taxDemoResult.newRegimeTax, 'INR', privacyMode)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted">
                        {isGu ? 'જૂની વ્યવસ્થા' : 'Old Tax Regime'}
                      </span>
                      <span className="font-numeric font-bold text-ink dark:text-white">
                        {formatMoney(taxDemoResult.oldRegimeTax, 'INR', privacyMode)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-warn-soft px-2.5 py-1.5 font-semibold text-warn">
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

          {/* Bento Grid: Four Household Questions Summary Strip */}
          <div className="wdw-ledger-sheet p-5 sm:p-6">
            <h3 className="font-editorial text-lg font-bold tracking-tight text-primary-ink sm:text-xl dark:text-ink">
              {isGu
                ? 'દરેક પાનું ફક્ત ચાર જરૂરી સવાલોના જવાબ આપે છે'
                : 'Every screen earns its space around four household questions'}
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              {[
                {
                  num: '01',
                  span: 'lg:col-span-7',
                  q: isGu ? 'આ મહિને કેટલી આવક થઈ?' : 'What came in this month?',
                  a: isGu
                    ? 'પગાર, વ્યવસાય અને અન્ય આવક એક જ માસિક સ્ટેટમેન્ટમાં.'
                    : 'Salaries, retainers, and credits grouped in one calm total.',
                },
                {
                  num: '02',
                  span: 'lg:col-span-5',
                  q: isGu ? 'પૈસા ક્યાં ખર્ચાયા?' : 'Where did it go?',
                  a: isGu
                    ? 'કોઈ પણ શ્રેણી પર ક્લિક કરો અને તેની દરેક પાવતી જુઓ.'
                    : 'Inspect any spending category down to every merchant receipt.',
                },
                {
                  num: '03',
                  span: 'lg:col-span-5',
                  q: isGu ? 'આગળ શેના પર ધ્યાન આપવું?' : 'What needs our attention next?',
                  a: isGu
                    ? 'આવનારા બિલ, દૈનિક મર્યાદા અને ટેક્સ બચત અગાઉથી જુઓ.'
                    : 'Upcoming bills, daily safe spend, and tax choices surface early.',
                },
                {
                  num: '04',
                  span: 'lg:col-span-7',
                  q: isGu ? 'પરિવારમાં કોણ શું જોઈ શકે?' : 'Who in the family is allowed to see this?',
                  a: isGu
                    ? 'ભાગીદાર, આશ્રિત અને CA માટે અલગ મર્યાદિત દૃશ્ય અને ગોપનીયતા.'
                    : 'Scoped views for partner, dependent & CA plus instant masking.',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className={`rounded-2xl border border-line bg-surface p-4 transition hover:border-accent-line ${item.span}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-numeric inline-flex h-6 w-7 items-center justify-center rounded-lg bg-accent-soft text-xs font-extrabold text-accent-ink">
                      {item.num}
                    </span>
                    <span className="text-sm font-bold text-ink">{item.q}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </RevealSection>

        {/* Interactive Calculators Showcase */}
        <RevealSection id="calculators" className="space-y-4">
          <div className="max-w-[700px]">
            <h2 className="text-2xl font-bold tracking-tight text-primary-ink sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.calcsTitle')}
            </h2>
            <p className="mt-1 text-[15px] text-muted">{t('pub.calcsSub')}</p>
          </div>
          <Suspense
            fallback={
              <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface dark:bg-card" />
            }
          >
            <CalculatorsFireView initialTab="tax" embedded />
          </Suspense>
        </RevealSection>

        {/* Commercial Pricing (unchanged ₹1/₹2 pricing structure) */}
        <RevealSection id="pricing">
          <PricingView embedded onSelectPlanAuth={(tier) => openAuth('signup', tier)} />
        </RevealSection>

        {/* FAQ Accordion */}
        <RevealSection id="faq" className="mx-auto max-w-[720px] space-y-4">
          <h2 className="text-center text-2xl font-bold tracking-tight text-primary-ink sm:text-[32px] dark:text-white">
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
                    className="flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-ink dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted transition ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-line px-5 py-3.5 text-[14px] leading-relaxed text-muted dark:border-line-subtle">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </RevealSection>

        {/* Quiet Single-Cluster Closing Action */}
        <section className="wdw-ledger-sheet p-7 text-center sm:p-10">
          <h2 className="font-display mx-auto max-w-[640px] text-2xl font-extrabold tracking-tight text-primary-ink sm:text-[30px] dark:text-white">
            {t('pub.bottomCtaTitle')}
          </h2>
          <p className="mx-auto mt-2.5 max-w-[540px] text-sm leading-relaxed text-muted">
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

      <footer className="border-t border-line bg-surface-low py-10 text-xs text-muted dark:bg-card">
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
                className="inline-flex min-h-[44px] items-center font-semibold text-accent-ink hover:underline"
              >
                {t('layout.installApp')}
              </button>
            )}
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('legal.navPrivacy')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('legal.navTerms')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('refund-policy')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('legal.navRefund')}
            </button>
            <button
              type="button"
              onClick={() => openLegal('contact')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('legal.navContact')}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signin')}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('pub.signInBtn')}
            </button>
            <button
              type="button"
              onClick={() => enterGuestDemo(3)}
              className="inline-flex min-h-[44px] items-center font-semibold hover:text-accent-ink"
            >
              {t('pub.tryAdvisorDemo')}
            </button>
          </div>
        </div>
      </footer>

      {/* Accessible Selectable-HTML Sample Receipt Modal */}
      {sampleReceiptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={closeSampleReceipt}
        >
          <div
            ref={sampleReceiptModalRef}
            role="dialog"
            aria-modal="true"
            aria-label={isGu ? 'નમૂના પાવતી વિગત' : 'Sample receipt preview'}
            onClick={(e) => e.stopPropagation()}
            className="wdw-ledger-sheet wdw-ledger-ruled w-full max-w-lg overflow-hidden p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="label-caps text-primary-ink dark:text-accent-ink">
                  {isGu ? 'નમૂના કરિયાણાની પાવતી' : 'Sample Grocery Receipt'}
                </div>
                <h3 className="font-editorial mt-0.5 text-lg font-semibold text-ink dark:text-white">
                  {localizeEntityText(sampleReceiptTx.merchant, language)}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeSampleReceipt}
                aria-label={isGu ? 'પાવતી બંધ કરો' : 'Close receipt preview'}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted hover:bg-surface-low"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!stillLifeHidden && (
              <div className="mt-4 overflow-hidden rounded-xl border border-line">
                <picture>
                  <source srcSet="/images/grocery-receipt-still-life.webp" type="image/webp" />
                  <img
                    src="/images/grocery-receipt-still-life.png"
                    alt={
                      isGu
                        ? 'કરિયાણા, પાવતી અને સ્ટીલના દૂધના વાસણની ઝલક'
                        : 'Still life of groceries, folded receipt, and steel milk vessel'
                    }
                    width={720}
                    height={480}
                    onError={() => setStillLifeHidden(true)}
                    className="aspect-[16/9] w-full object-cover object-center"
                  />
                </picture>
              </div>
            )}

            <div className="mt-4 select-text rounded-xl border border-line bg-white p-4 text-xs dark:bg-card">
              <div className="flex items-center justify-between border-b border-dashed border-line pb-2">
                <span className="font-semibold text-muted">
                  {isGu ? 'દુકાન' : 'Merchant'}
                </span>
                <span className="font-bold text-ink dark:text-white">
                  {localizeEntityText(sampleReceiptTx.merchant, language)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-dashed border-line py-2">
                <span className="font-semibold text-muted">
                  {isGu ? 'તારીખ' : 'Date'}
                </span>
                <span className="font-numeric font-semibold text-ink dark:text-white">
                  {localizeShortDay(sampleReceiptTx.date, language)} ({sampleReceiptTx.date})
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-dashed border-line py-2">
                <span className="font-semibold text-muted">
                  {isGu ? 'શ્રેણી અને સભ્ય' : 'Category & Member'}
                </span>
                <span className="font-semibold text-ink dark:text-white">
                  {localizeCategoryName(sampleReceiptCategory, language)} ·{' '}
                  {localizeMemberName(sampleReceiptMember, language)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-dashed border-line py-2">
                <span className="font-semibold text-muted">
                  {isGu ? 'ચુકવણી ખાતું' : 'Paid from'}
                </span>
                <span className="font-semibold text-ink dark:text-white">
                  {localizeAccountName(sampleReceiptAccount, language)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3 text-sm">
                <span className="font-bold text-primary-ink dark:text-accent-ink">
                  {isGu ? 'કુલ બિલ રકમ' : 'Total Receipt Amount'}
                </span>
                <span className="font-numeric text-lg font-extrabold text-primary-ink dark:text-accent-ink">
                  {formatMoney(sampleReceiptTx.amount, 'INR', privacyMode)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {!sampleAmulBillAdded ? (
                <button
                  type="button"
                  onClick={addSampleAmulBill}
                  className="wdw-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('pub.demo1AfterBtn')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    closeSampleReceipt();
                    enterSampleMonthDemo('dashboard', sampleMonth, INDIAN_SAMPLE_GROCERIES_CAT_ID);
                  }}
                  className="wdw-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 text-xs font-bold"
                >
                  <span>{t('pub.demo1DestBtn')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeSampleReceipt}
                className="wdw-btn-secondary inline-flex min-h-[40px] items-center px-4 text-xs font-semibold"
              >
                {isGu ? 'બંધ કરો' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
