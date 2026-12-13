import React from 'react';
import {
  ArrowLeft,
  Clock,
  FileCheck2,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { PublicLegalPage } from '../types/finance';
import { LanguageToggle } from '../components/LanguageToggle';
import { BrandLogoButton, BrandMark, BrandWordmark } from '../components/BrandMark';
import { LEGAL_DOCUMENT_SECTIONS } from '../data/legalDocuments';
import { useI18n } from '../i18n/useI18n';

export const LegalPagesView: React.FC<{
  activePage: PublicLegalPage;
  onSelectPage: (page: PublicLegalPage) => void;
  onBackHome: () => void;
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
}> = ({ activePage, onSelectPage, onBackHome, onOpenAuth }) => {
  const { language, t } = useI18n();

  const tabs: Array<{
    id: PublicLegalPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'privacy', label: t('legal.navPrivacy'), icon: Lock },
    { id: 'terms', label: t('legal.navTerms'), icon: FileCheck2 },
    { id: 'refund-policy', label: t('legal.navRefund'), icon: RefreshCw },
    { id: 'contact', label: t('legal.navContact'), icon: HelpCircle },
  ];

  const contentMap: Record<PublicLegalPage, { title: string; p1: string; p2: string }> = {
    privacy: {
      title: t('legal.navPrivacy'),
      p1: t('legal.privacyBody1'),
      p2: t('legal.privacyBody2'),
    },
    terms: {
      title: t('legal.navTerms'),
      p1: t('legal.termsBody1'),
      p2: t('legal.termsBody2'),
    },
    'refund-policy': {
      title: t('legal.navRefund'),
      p1: t('legal.refundBody1'),
      p2: t('legal.refundBody2'),
    },
    contact: {
      title: t('legal.navContact'),
      p1: t('legal.contactBody1'),
      p2: t('legal.contactBody2'),
    },
  };

  const activeContent = contentMap[activePage];
  const sections = LEGAL_DOCUMENT_SECTIONS[activePage] ?? [];

  return (
    <div className="bg-mesh-hero min-h-screen overflow-x-clip text-ink">
      {/* Sticky Mobbin-Clean Top Navigation Bar (1280px container, Warm Domestic Wealth surfaces) */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md dark:border-line-subtle">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <BrandLogoButton
              size="sm"
              ariaLabel={`${t('brand.name')} — ${t('auth.backHome')}`}
              onClick={onBackHome}
            />
            <button
              type="button"
              onClick={onBackHome}
              className="hidden min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted transition hover:bg-surface-low hover:text-primary-ink sm:inline-flex dark:hover:bg-card dark:hover:text-accent-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span>{t('auth.backHome')}</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageToggle />
            {onOpenAuth && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="hidden min-h-[44px] items-center rounded-lg px-3 text-xs font-semibold text-ink transition hover:bg-surface-low sm:inline-flex dark:hover:bg-card"
                >
                  {t('pub.signInBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="wdw-btn-primary inline-flex min-h-[44px] items-center px-3.5 text-xs font-semibold shadow-2xs"
                >
                  {t('pub.createAccountBtn')}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Generous Mobbin-Inspired Centered Title Block inside 720px PDF Reading Column */}
      <section className="mx-auto max-w-[720px] px-4 pt-10 pb-6 text-center sm:px-6 sm:pt-14 sm:pb-8">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1 text-[11px] font-semibold text-warn ring-1 ring-warn-line/80">
          <ShieldCheck className="h-3.5 w-3.5 text-warn" />
          <span>{t('legal.badge')}</span>
        </div>
        <h1 className="font-display mt-4 text-[32px] leading-[1.15] font-extrabold tracking-[-0.025em] text-primary-ink sm:text-[46px] dark:text-white">
          {activeContent.title}
        </h1>
        <p className="mt-3 text-xs font-semibold tracking-wide text-muted sm:text-sm">
          {t('legal.lastUpdated')}
        </p>
      </section>

      {/* Main Editorial Container — strictly 680-760px (max-w-[720px]) per attached PDF */}
      <main className="mx-auto max-w-[720px] space-y-6 px-4 pb-16 sm:px-6">
        {/* Single Unique Legal Page Switcher Tabs (min 44px tap targets) */}
        <nav
          aria-label="Legal sections"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = tab.id === activePage;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPage(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  selected
                    ? 'bg-primary text-white shadow-xs dark:bg-primary'
                    : 'border border-line bg-white text-muted hover:border-accent-line/40 hover:bg-surface-low dark:bg-card'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Contact Us Highlight Grid (preserved unique matches for tested strings) */}
        {activePage === 'contact' ? (
          <article className="wdw-card-elevated space-y-6 rounded-3xl p-6 sm:p-10">
            <div className="space-y-3 border-b border-line-subtle pb-6">
              <p className="text-[15px] leading-[1.75] text-ink sm:text-[16px]">
                {activeContent.p1}
              </p>
              <p className="text-[15px] leading-[1.75] text-muted sm:text-[16px]">
                {activeContent.p2}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="wdw-surface-tier rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-primary-ink dark:text-accent-ink">
                  <Mail className="h-4 w-4 text-accent-ink" />
                  <span>Email SLA</span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-muted">
                  &lt; 24 business hours
                </p>
              </div>
              <div className="wdw-surface-tier rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-primary-ink dark:text-accent-ink">
                  <Clock className="h-4 w-4 text-warn" />
                  <span>Desk Hours</span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-muted">
                  Mon–Sat · 10 AM–6:30 PM IST
                </p>
              </div>
              <div className="wdw-surface-tier rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-primary-ink dark:text-accent-ink">
                  <MapPin className="h-4 w-4 text-accent-ink" />
                  <span>Jurisdiction</span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-muted">
                  Gujarat, India
                </p>
              </div>
            </div>

            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="space-y-3 pt-2">
                <h2 className="font-display text-lg font-bold text-primary-ink sm:text-xl dark:text-white">
                  {language === 'gu' ? sec.headingGu : sec.headingEn}
                </h2>
                {(language === 'gu' ? sec.paragraphsGu : sec.paragraphsEn).map((para) => (
                  <p
                    key={para}
                    className="text-[15px] leading-[1.75] text-muted sm:text-[16px]"
                  >
                    {para}
                  </p>
                ))}
                {(language === 'gu' ? sec.bulletsGu : sec.bulletsEn) && (
                  <ul className="space-y-2.5 pt-1">
                    {(language === 'gu' ? sec.bulletsGu : sec.bulletsEn)!.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 text-[15px] leading-[1.7] text-ink"
                      >
                        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <div className="flex flex-wrap items-center gap-3 border-t border-line-subtle pt-5">
              <a
                href="mailto:shalinpatel1102@gmail.com"
                className="wdw-btn-primary inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-bold shadow-xs"
              >
                <Mail className="h-4 w-4" />
                <span>{t('legal.contactDirectEmail')}</span>
              </a>
              <a
                href="tel:+918160982125"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-xs font-semibold text-ink transition hover:bg-surface-low dark:bg-card"
              >
                <Phone className="h-4 w-4 text-accent-ink" />
                <span>Call Desk</span>
              </a>
            </div>
          </article>
        ) : (
          <article className="wdw-card-elevated space-y-8 rounded-3xl p-6 sm:p-10">
            {/* Lead Executive Summary */}
            <div className="space-y-4 border-b border-line-subtle pb-6">
              <p className="text-[16px] leading-[1.75] font-medium text-ink sm:text-[17px]">
                {activeContent.p1}
              </p>
              <p className="text-[15px] leading-[1.75] text-muted sm:text-[16px]">
                {activeContent.p2}
              </p>
            </div>

            {/* Quick Section Jump Pills */}
            {sections.length > 1 && (
              <div className="wdw-surface-tier rounded-2xl p-4">
                <div className="label-caps text-muted">
                  {t('legal.tocLabel')}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {sections.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-line bg-white px-3 py-1 text-xs font-semibold text-primary-ink transition hover:border-accent-line hover:bg-surface-low dark:bg-card dark:text-accent-ink"
                    >
                      {language === 'gu' ? sec.headingGu : sec.headingEn}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Structured Long-Form Clauses (~65-75ch readability) */}
            <div className="space-y-9">
              {sections.map((sec) => (
                <section
                  key={sec.id}
                  id={sec.id}
                  className="scroll-mt-24 space-y-3 border-b border-line-subtle/80 pb-7 last:border-b-0 last:pb-0 dark:border-line-subtle"
                >
                  <h2 className="font-display text-lg font-bold tracking-tight text-primary-ink sm:text-xl dark:text-white">
                    {language === 'gu' ? sec.headingGu : sec.headingEn}
                  </h2>
                  {(language === 'gu' ? sec.paragraphsGu : sec.paragraphsEn).map((para) => (
                    <p
                      key={para}
                      className="text-[15px] leading-[1.78] text-muted sm:text-[16px]"
                    >
                      {para}
                    </p>
                  ))}
                  {(language === 'gu' ? sec.bulletsGu : sec.bulletsEn) && (
                    <ul className="space-y-2.5 pt-1">
                      {(language === 'gu' ? sec.bulletsGu : sec.bulletsEn)!.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-3 text-[15px] leading-[1.72] text-ink"
                        >
                          <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        )}
      </main>

      {/* Clean Minimal Editorial Footer */}
      <footer className="border-t border-line bg-surface-low/80 py-8 text-xs text-muted dark:border-line-subtle dark:bg-card">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              aria-label={t('auth.backHome')}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-1 py-1 text-left transition hover:opacity-90"
            >
              <BrandMark size="sm" />
              <BrandWordmark size="sm" />
            </button>
            <span>· {t('pub.footerDisclaimer')}</span>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 font-semibold text-primary-ink hover:bg-white/70 dark:text-accent-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('auth.backHome')}</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
