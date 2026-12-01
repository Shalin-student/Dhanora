import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Flame,
  Globe,
  HeartHandshake,
  Landmark,
  Lock,
  Menu,
  Moon,
  PiggyBank,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { PlanTier, PublicLegalPage } from '../types/finance';
import { CalculatorsFireView } from '../pages/CalculatorsFireView';
import { PricingView } from '../pages/PricingView';
import { LegalPagesView } from '../pages/LegalPagesView';
import { AuthPages, type AuthScreenMode } from './AuthPages';
import { HeroProductPreview } from './HeroProductPreview';
import { BrandLogoButton, BrandMark, BrandWordmark } from './BrandMark';
import { LanguageToggle } from './LanguageToggle';
import { buildGoogleOAuthStartUrl } from '../storage/syncClient';
import { useI18n } from '../i18n/useI18n';

const GoogleMarkSvg: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36s.14-1.62.39-2.36V6.18H1.03C.37 7.49 0 8.97 0 11.68s.37 4.19 1.03 5.5l4-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 7.18l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
    />
  </svg>
);

function resolveInitialPublicRoute(): {
  route: 'landing' | 'auth' | 'legal';
  authMode: AuthScreenMode;
  legalPage: PublicLegalPage;
  inviteCode?: string;
  resetToken?: string;
  scrollSection?: 'pricing' | 'calculators';
} {
  if (typeof window === 'undefined') {
    return { route: 'landing', authMode: 'signin', legalPage: 'privacy' };
  }
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const inviteCode = params.get('code') || params.get('invite') || undefined;
  const resetToken =
    params.get('resetToken') || (path === '/reset-password' ? params.get('token') || '' : undefined);
  if (path === '/reset-password' || resetToken) {
    return {
      route: 'auth',
      authMode: 'reset',
      legalPage: 'privacy',
      resetToken: resetToken || undefined,
    };
  }
  if (path === '/signin') return { route: 'auth', authMode: 'signin', legalPage: 'privacy' };
  if (path === '/signup' || path === '/invite' || inviteCode) {
    return { route: 'auth', authMode: 'signup', legalPage: 'privacy', inviteCode };
  }
  if (path === '/privacy') return { route: 'legal', authMode: 'signin', legalPage: 'privacy' };
  if (path === '/terms') return { route: 'legal', authMode: 'signin', legalPage: 'terms' };
  if (path === '/refund-policy') {
    return { route: 'legal', authMode: 'signin', legalPage: 'refund-policy' };
  }
  if (path === '/contact') return { route: 'legal', authMode: 'signin', legalPage: 'contact' };
  if (path === '/pricing') {
    return { route: 'landing', authMode: 'signin', legalPage: 'privacy', scrollSection: 'pricing' };
  }
  if (path === '/calculators') {
    return {
      route: 'landing',
      authMode: 'signin',
      legalPage: 'privacy',
      scrollSection: 'calculators',
    };
  }
  return { route: 'landing', authMode: 'signin', legalPage: 'privacy' };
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
    enterGuestDemo,
    updateSettings,
    canInstallPwa,
    triggerInstallPwa,
    oauthNotice,
    dismissOauthNotice,
    pushToast,
  } = useFinance();
  const { t } = useI18n();
  const isDark = state.settings.theme === 'dark';

  const initial = resolveInitialPublicRoute();
  const [route, setRoute] = useState<'landing' | 'auth' | 'legal'>(initial.route);
  const [authMode, setAuthMode] = useState<AuthScreenMode>(initial.authMode);
  const [legalPage, setLegalPage] = useState<PublicLegalPage>(initial.legalPage);
  const [initialInviteCode] = useState<string | undefined>(initial.inviteCode);
  const [initialResetToken] = useState<string | undefined>(initial.resetToken);
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>('free');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const startHeroGoogleAuth = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      pushToast(t('auth.oauthErrOffline'));
      return;
    }
    const url = buildGoogleOAuthStartUrl({
      serverUrl: state.settings.syncServerUrl || undefined,
      mode: 'signup',
      plan: 'plus',
    });
    if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
      window.location.assign(url);
    }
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

  const modules = [
    {
      icon: TrendingUp,
      color: 'bg-[#064E3B]/10 text-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]',
      title: t('pub.mod1Title'),
      desc: t('pub.mod1Desc'),
    },
    {
      icon: PiggyBank,
      color: 'bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#ffdcc3]',
      title: t('pub.mod2Title'),
      desc: t('pub.mod2Desc'),
    },
    {
      icon: Landmark,
      color: 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#004d47]/50 dark:text-[#9cf2e8]',
      title: t('pub.mod3Title'),
      desc: t('pub.mod3Desc'),
    },
    {
      icon: Target,
      color: 'bg-[#FEF3C7] text-[#D97706] dark:bg-[#904d00]/40 dark:text-[#ffb77d]',
      title: t('pub.mod4Title'),
      desc: t('pub.mod4Desc'),
    },
    {
      icon: Flame,
      color: 'bg-[#10B981]/12 text-[#064E3B] dark:bg-[#10B981]/20 dark:text-[#95d3ba]',
      title: t('pub.mod5Title'),
      desc: t('pub.mod5Desc'),
    },
    {
      icon: ShieldCheck,
      color: 'bg-[#004d47]/10 text-[#004d47] dark:bg-[#004d47]/50 dark:text-[#80d5cb]',
      title: t('pub.mod6Title'),
      desc: t('pub.mod6Desc'),
    },
    {
      icon: CalendarClock,
      color: 'bg-[#eaedff] text-[#131b2e] dark:bg-[#232f4f] dark:text-[#eef0ff]',
      title: t('pub.mod7Title'),
      desc: t('pub.mod7Desc'),
    },
  ];

  const personas = [
    {
      icon: HeartHandshake,
      color: 'bg-[#064E3B]/10 text-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]',
      title: t('pub.persona1Title'),
      desc: t('pub.persona1Desc'),
    },
    {
      icon: Users,
      color: 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#004d47]/50 dark:text-[#9cf2e8]',
      title: t('pub.persona2Title'),
      desc: t('pub.persona2Desc'),
    },
    {
      icon: Globe,
      color: 'bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#ffdcc3]',
      title: t('pub.persona3Title'),
      desc: t('pub.persona3Desc'),
    },
    {
      icon: Briefcase,
      color: 'bg-[#eaedff] text-[#003430] dark:bg-[#232f4f] dark:text-[#80d5cb]',
      title: t('pub.persona4Title'),
      desc: t('pub.persona4Desc'),
    },
  ];

  const faqs = [
    { q: t('pub.faq1Q'), a: t('pub.faq1A') },
    { q: t('pub.faq2Q'), a: t('pub.faq2A') },
    { q: t('pub.faq3Q'), a: t('pub.faq3A') },
    { q: t('pub.faq4Q'), a: t('pub.faq4A') },
    { q: t('pub.faq5Q'), a: t('pub.faq5A') },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#faf8ff] text-[#131b2e] dark:bg-[#0b1120] dark:text-[#eef0ff]">
      {/* Sticky Marketing Navbar — PDF Content Container 1280px, clean 360px phone header */}
      <header className="sticky top-0 z-40 border-b border-[#bfc9c3]/40 bg-[#faf8ff]/95 backdrop-blur-md dark:border-[#232f4f] dark:bg-[#0b1120]/95">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-6 sm:py-3 lg:px-8">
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

          <nav className="hidden items-center gap-6 text-xs font-semibold text-[#404944] lg:flex dark:text-[#bfc9c3]">
            <a href="#features" className="transition hover:text-[#003527] dark:hover:text-[#b0f0d6]">
              {t('pub.navFeatures')}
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

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#404944] hover:bg-[#f2f3ff] sm:inline-flex dark:border-[#2f3b52] dark:bg-[#131b2e] dark:text-[#eef0ff] dark:hover:bg-[#1c2640]"
              aria-label={t('a11y.darkToggle')}
            >
              {isDark ? <Sun className="h-4 w-4 text-[#fe932c]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signin')}
              className="hidden min-h-[44px] items-center whitespace-nowrap rounded-lg border border-[#bfc9c3] bg-white px-3 text-xs font-semibold text-[#131b2e] transition hover:bg-[#f2f3ff] min-[420px]:inline-flex dark:border-[#2f3b52] dark:bg-[#131b2e] dark:text-[#eef0ff]"
            >
              {t('pub.signInBtn')}
            </button>
            <button
              type="button"
              onClick={() => openAuth('signup')}
              className="wdw-btn-primary hidden min-h-[44px] items-center whitespace-nowrap px-4 text-xs font-bold shadow-xs sm:inline-flex"
            >
              {t('pub.createAccountBtn')}
            </button>
            <button
              type="button"
              aria-label={t('pub.navMenuAria')}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#131b2e] lg:hidden dark:border-[#2f3b52] dark:bg-[#131b2e] dark:text-[#eef0ff]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#bfc9c3]/40 bg-white px-4 py-3 lg:hidden dark:border-[#232f4f] dark:bg-[#131b2e]">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-1">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#131b2e] hover:bg-[#f2f3ff] dark:text-[#eef0ff]"
              >
                {t('pub.navFeatures')}
              </a>
              <a
                href="#calculators"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#131b2e] hover:bg-[#f2f3ff] dark:text-[#eef0ff]"
              >
                {t('pub.navCalculators')}
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#131b2e] hover:bg-[#f2f3ff] dark:text-[#eef0ff]"
              >
                {t('pub.navPricing')}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#131b2e] hover:bg-[#f2f3ff] dark:text-[#eef0ff]"
              >
                {t('pub.navFaq')}
              </a>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2 dark:border-[#232f4f]">
                <button
                  type="button"
                  onClick={() => openAuth('signin')}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#bfc9c3] bg-white px-4 text-xs font-semibold text-[#131b2e] dark:border-[#2f3b52] dark:bg-[#172036] dark:text-[#eef0ff]"
                >
                  {t('pub.signInBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#bfc9c3]/70 px-3 text-xs font-semibold text-[#404944] dark:border-[#2f3b52] dark:text-[#bfc9c3]"
                >
                  {isDark ? <Sun className="h-4 w-4 text-[#fe932c]" /> : <Moon className="h-4 w-4" />}
                  <span>{t('a11y.darkToggle')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('signup', 'plus')}
                  className="wdw-btn-primary flex min-h-[44px] flex-1 items-center justify-center px-3 text-xs font-bold"
                >
                  {t('pub.ctaStartFree')}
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

      {/* Above-the-Fold Centered Big-Brand Hero + Wide 1400px Interactive Vault Showcase */}
      <section className="bg-mesh-hero border-b border-[#bfc9c3]/30 pt-10 pb-12 sm:pt-14 sm:pb-16 dark:border-[#232f4f]">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[820px] text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-[#904d00] ring-1 ring-[#FCD34D]/80 dark:bg-[#904d00]/40 dark:text-[#ffdcc3] dark:ring-[#fe932c]/30">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
              <span>{t('pub.heroBadge')}</span>
            </span>

            <h1 className="font-display mt-5 text-[34px] leading-[1.09] font-extrabold tracking-[-0.028em] text-[#003527] sm:text-[52px] lg:text-[60px] dark:text-white">
              {t('pub.heroTitle')}
            </h1>

            <p className="mx-auto mt-5 max-w-[660px] text-[16px] leading-[1.6] text-[#404944] sm:text-[19px] dark:text-[#bfc9c3]">
              {t('pub.heroSub')}
            </p>

            {/* Primary CTA Cluster (Monarch + Copilot + Fold + YNAB Benchmark Synthesis) */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openAuth('signup', 'plus')}
                className="wdw-btn-primary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold shadow-md transition hover:-translate-y-0.5"
              >
                <span>{t('pub.ctaStartFree')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={startHeroGoogleAuth}
                className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-[#bfc9c3] bg-white px-5 py-3 text-sm font-semibold text-[#131b2e] shadow-2xs transition hover:bg-[#f2f3ff] dark:border-[#2f3b52] dark:bg-[#131b2e] dark:text-[#eef0ff] dark:hover:bg-[#1c2640]"
              >
                <GoogleMarkSvg />
                <span>{t('auth.continueWithGoogle')}</span>
              </button>

              <button
                type="button"
                onClick={() => enterGuestDemo(0)}
                className="wdw-btn-secondary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold sm:text-sm"
              >
                <Users className="h-4 w-4 shrink-0" />
                <span>{t('pub.ctaSampleFamily')}</span>
              </button>
            </div>

            <p className="mt-3 text-xs font-medium text-[#707974] dark:text-[#bfc9c3]">
              {t('pub.heroRiskReversal')}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#064E3B] dark:text-[#80bea6]" />
                {t('pub.trust1')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#6ac0b6]" />
                {t('pub.trust2')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                {t('pub.trust3')}
              </span>
              <a
                href="#calculators"
                className="inline-flex min-h-[36px] items-center gap-1.5 font-bold text-[#003527] underline decoration-[#D97706] underline-offset-4 hover:text-[#0F766E] dark:text-[#b0f0d6]"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{t('pub.ctaCalculators')}</span>
              </a>
            </div>
          </div>

          <div className="mt-10 sm:mt-12">
            <HeroProductPreview />
          </div>
        </div>
      </section>

      {/* Main Content Container — PDF Cheat Sheet 1280px Ladder */}
      <main className="mx-auto max-w-[1280px] space-y-16 px-4 py-12 sm:px-6 lg:px-8 sm:py-16">
        {/* Household Persona Bento Grid */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.personasTitle')}
            </h2>
            <p className="mt-1.5 text-[15px] text-[#404944] dark:text-[#bfc9c3]">{t('pub.personasSub')}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {personas.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="wdw-card p-6 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-[#131b2e] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[20px] text-[#404944] dark:text-[#bfc9c3]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7 Color-Coded Modules */}
        <section id="features" className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.modulesTitle')}
            </h2>
            <p className="mt-1.5 text-[15px] text-[#404944] dark:text-[#bfc9c3]">{t('pub.modulesSub')}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="wdw-card p-6 transition hover:border-[#0F766E]/30 hover:shadow-md"
                >
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${mod.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-[#131b2e] dark:text-white">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-[20px] text-[#404944] dark:text-[#bfc9c3]">
                    {mod.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Security & Ownership Strip */}
        <section className="wdw-hero-vault p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-[#b0f0d6]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t('brand.name')} Security
              </div>
              <h2 className="mt-2.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                {t('pub.secBannerTitle')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openAuth('signup')}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#FEF3C7] px-5 py-2.5 text-xs font-bold text-[#904d00] shadow-xs transition hover:bg-[#fde68a]"
            >
              {t('pub.ctaStartFree')}
            </button>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {[t('pub.sec1'), t('pub.sec2'), t('pub.sec3')].map((line) => (
              <div
                key={line}
                className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-white/8 p-3.5 text-xs text-[#b0f0d6]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                <span className="text-white/95">{line}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Calculators Showcase */}
        <section id="calculators" className="space-y-4">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-white">
              {t('pub.calcsTitle')}
            </h2>
            <p className="mt-1 text-[15px] text-[#404944] dark:text-[#bfc9c3]">{t('pub.calcsSub')}</p>
          </div>
          <CalculatorsFireView initialTab="tax" embedded />
        </section>

        {/* Commercial Pricing */}
        <section id="pricing">
          <PricingView
            embedded
            onSelectPlanAuth={(tier) => openAuth('signup', tier)}
          />
        </section>

        {/* FAQ Accordion — 720px long-form reading column */}
        <section id="faq" className="mx-auto max-w-[720px] space-y-4">
          <h2 className="text-center text-2xl font-bold tracking-tight text-[#003527] sm:text-[32px] dark:text-white">
            {t('pub.faqTitle')}
          </h2>
          <div className="space-y-2.5">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="wdw-card overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#131b2e] dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#404944] transition ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#F1F5F9] px-5 py-3.5 text-[14px] leading-relaxed text-[#404944] dark:border-[#232f4f] dark:text-[#bfc9c3]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Conversion CTA Section */}
        <section className="wdw-card-elevated rounded-3xl border-[#064E3B]/15 bg-[#f2f3ff]/80 p-8 text-center sm:p-12 dark:bg-[#131b2e]">
          <h2 className="font-display mx-auto max-w-[680px] text-2xl font-extrabold tracking-tight text-[#003527] sm:text-[34px] sm:leading-[1.18] dark:text-white">
            {t('pub.bottomCtaTitle')}
          </h2>
          <p className="mx-auto mt-3 max-w-[580px] text-sm leading-relaxed text-[#404944] sm:text-base dark:text-[#bfc9c3]">
            {t('pub.bottomCtaSub')}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openAuth('signup', 'plus')}
              className="wdw-btn-primary inline-flex min-h-[48px] items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold shadow-sm"
            >
              <span>{t('pub.ctaStartFree')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={startHeroGoogleAuth}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#bfc9c3] bg-white px-5 py-3 text-sm font-semibold text-[#131b2e] hover:bg-[#faf8ff] dark:border-[#2f3b52] dark:bg-[#172036] dark:text-[#eef0ff]"
            >
              <GoogleMarkSvg />
              <span>{t('auth.continueWithGoogle')}</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#bfc9c3]/40 bg-[#f2f3ff]/80 py-10 text-xs text-[#404944] dark:border-[#232f4f] dark:bg-[#131b2e] dark:text-[#bfc9c3]">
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
