import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Receipt,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { HeroProductPreview } from './HeroProductPreview';
import { NumberTicker } from './LandingMicroMotion';
import { useI18n } from '../i18n/useI18n';
import { formatMoney } from '../utils/currency';

interface HeroCarouselProps {
  onExploreSampleMonth: (monthKey: string) => void;
  privacyMode: boolean;
}

const SLIDE_COUNT = 5;
const AUTO_ADVANCE_MS = 7000;

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  onExploreSampleMonth,
  privacyMode,
}) => {
  const { t, language } = useI18n();
  const isGu = language === 'gu';

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [loopFinished, setLoopFinished] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});
  const advanceCountRef = useRef(0);

  const slidesMeta = [
    { tab: t('pub.heroSlides.s1Tab'), title: t('pub.heroSlides.s1Title') },
    { tab: t('pub.heroSlides.s2Tab'), title: t('pub.heroSlides.s2Title') },
    { tab: t('pub.heroSlides.s3Tab'), title: t('pub.heroSlides.s3Title') },
    { tab: t('pub.heroSlides.s4Tab'), title: t('pub.heroSlides.s4Title') },
    { tab: t('pub.heroSlides.s5Tab'), title: t('pub.heroSlides.s5Title') },
  ];

  const goTo = useCallback((idx: number, manual = false) => {
    const normalized = ((idx % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;
    setActiveIndex(normalized);
    if (manual) {
      setLoopFinished(true);
    }
  }, []);

  const goNext = useCallback(
    (manual = false) => {
      setActiveIndex((prev) => (prev + 1) % SLIDE_COUNT);
      if (manual) {
        setLoopFinished(true);
      }
    },
    []
  );

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + SLIDE_COUNT) % SLIDE_COUNT);
    setLoopFinished(true);
  }, []);

  // Calm 7-second auto-advance that stops cleanly after 1 full loop and respects reduced motion.
  useEffect(() => {
    if (import.meta.env.MODE === 'test' || paused || loopFinished) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      advanceCountRef.current += 1;
      if (advanceCountRef.current >= SLIDE_COUNT) {
        setActiveIndex(0);
        setLoopFinished(true);
        return;
      }
      setActiveIndex((prev) => (prev + 1) % SLIDE_COUNT);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [paused, loopFinished]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext(true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={t('pub.heroSlides.ariaLabel')}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      className="space-y-3 focus-visible:outline-none"
    >
      {/* Clear Non-Technical Step Tabs (always visible, unmistakable active mint pill) */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t('pub.heroSlides.ariaLabel')}>
        {slidesMeta.map((slide, idx) => {
          const isCurrent = activeIndex === idx;
          return (
            <button
              key={slide.tab}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => goTo(idx, true)}
              className={`min-h-[36px] rounded-xl px-2.5 py-1.5 text-xs transition ${
                isCurrent
                  ? 'dhanora-nav-active shadow-2xs'
                  : 'border border-line bg-card font-semibold text-muted hover:bg-surface-low hover:text-ink'
              }`}
            >
              {slide.tab}
            </button>
          );
        })}
      </div>

      {/* Active Slide Viewport */}
      <div className="min-w-0">
        {activeIndex === 0 && (
          <div className="wdw-panel-reveal" aria-label={slidesMeta[0].title}>
            <HeroProductPreview onExploreSampleMonth={onExploreSampleMonth} />
          </div>
        )}

        {activeIndex === 1 && (
          <div
            className="wdw-ledger-sheet wdw-ledger-ruled wdw-panel-reveal overflow-hidden"
            aria-label={slidesMeta[1].title}
          >
            <div className="relative overflow-hidden bg-surface-low">
              {!imgErrors[1] && (
                <picture>
                  <source srcSet="/images/family-gujarat-review-wide.webp" type="image/webp" />
                  <img
                    src="/images/family-gujarat-review-wide.png"
                    alt={
                      isGu
                        ? 'ગુજરાતી પરિવારના સભ્યો સાથે મળીને માસિક હિસાબ અને બજેટ તપાસે છે'
                        : 'Indian family reviewing their shared household monthly budget together at the dining table'
                    }
                    width={960}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    onError={() => setImgErrors((prev) => ({ ...prev, 1: true }))}
                    className="aspect-[16/10] w-full object-cover object-center"
                  />
                </picture>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-6">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-zinc-950/75 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur-xs">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{slidesMeta[1].tab}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold tracking-tight sm:text-xl">
                  {t('pub.heroSlides.s2Title')}
                </h2>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-200 sm:text-sm">
                  {t('pub.heroSlides.s2Desc')}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 divide-x divide-line-subtle bg-card p-3 text-center text-xs sm:p-4">
              <div>
                <div className="font-bold text-ink">{isGu ? 'ભાગીદાર' : 'Partner'}</div>
                <div className="mt-0.5 text-[11px] text-accent-ink">{isGu ? 'સંપૂર્ણ ઍક્સેસ' : 'Full shared ledger'}</div>
              </div>
              <div>
                <div className="font-bold text-ink">{isGu ? 'આશ્રિત' : 'Dependent'}</div>
                <div className="mt-0.5 text-[11px] text-muted">{isGu ? 'મર્યાદિત ખર્ચ' : 'Scoped allowance'}</div>
              </div>
              <div>
                <div className="font-bold text-ink">{isGu ? 'સલાહકાર (CA)' : 'CA Advisor'}</div>
                <div className="mt-0.5 text-[11px] text-muted">{isGu ? 'માત્ર વાંચન' : 'Read-only audit'}</div>
              </div>
            </div>
          </div>
        )}

        {activeIndex === 2 && (
          <div
            className="wdw-ledger-sheet wdw-ledger-ruled wdw-panel-reveal overflow-hidden"
            aria-label={slidesMeta[2].title}
          >
            <div className="relative overflow-hidden bg-surface-low">
              {!imgErrors[2] && (
                <picture>
                  <source srcSet="/images/grocery-receipt-still-life.webp" type="image/webp" />
                  <img
                    src="/images/grocery-receipt-still-life.png"
                    alt={
                      isGu
                        ? 'કરિયાણાની પાવતી, તાજું શાકભાજી અને દૈનિક પરિવાર હિસાબ નોંધણી'
                        : 'Everyday Indian household groceries and folded paper receipt beside a family ledger'
                    }
                    width={720}
                    height={480}
                    loading="lazy"
                    decoding="async"
                    onError={() => setImgErrors((prev) => ({ ...prev, 2: true }))}
                    className="aspect-[16/10] w-full object-cover object-center"
                  />
                </picture>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/88 via-zinc-950/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-6">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-zinc-950/75 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur-xs">
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{slidesMeta[2].tab}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold tracking-tight sm:text-xl">
                  {t('pub.heroSlides.s3Title')}
                </h2>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-200 sm:text-sm">
                  {t('pub.heroSlides.s3Desc')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-card px-4 py-3 text-xs sm:px-5">
              <div className="flex items-center gap-2 font-semibold text-ink">
                <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{isGu ? 'કરિયાણું અને રાશન · ૩ પાવતીઓ' : 'Groceries & Kitchen · 3 receipts logged'}</span>
              </div>
              <span className="font-numeric rounded-full bg-accent-soft px-2.5 py-1 font-bold text-accent-ink">
                {privacyMode ? '₹•••••' : '₹9,250 / ₹12,000'}
              </span>
            </div>
          </div>
        )}

        {activeIndex === 3 && (
          <div
            className="wdw-ledger-sheet wdw-ledger-ruled wdw-panel-reveal p-5 sm:p-6"
            aria-label={slidesMeta[3].title}
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-accent-line bg-accent-soft px-3 py-1 text-[11px] font-bold text-accent-ink">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{slidesMeta[3].tab}</span>
            </div>
            <h2 className="mt-3 text-lg font-bold tracking-tight text-primary-ink sm:text-xl">
              {t('pub.heroSlides.s4Title')}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
              {t('pub.heroSlides.s4Desc')}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border-2 border-accent-line bg-accent-soft/50 p-4">
                <div className="label-caps text-accent-ink">
                  {isGu ? 'નવી ટેક્સ વ્યવસ્થા (FY 26-27)' : 'New Tax Regime (FY 26-27)'}
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-ink">
                  {privacyMode ? (
                    '₹•••••'
                  ) : (
                    <NumberTicker value={97500} prefix="₹" />
                  )}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-accent-ink">
                  {isGu ? '₹15 લાખ આવક પર સરળ અને ઓછો ટેક્સ' : 'Lower tax on ₹15,00,000 salaried income'}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-surface p-4">
                <div className="label-caps text-muted">
                  {isGu ? 'જૂની ટેક્સ વ્યવસ્થા (80C + 80D)' : 'Old Tax Regime (80C + 80D)'}
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-ink">
                  {formatMoney(202800, 'INR', privacyMode)}
                </div>
                <div className="mt-1 text-[11px] font-medium text-muted">
                  {isGu ? 'વધુ કપાત હોય ત્યારે જ ફાયદાકારક' : 'Best only when deductions exceed ₹4L+'}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-xs">
              <span className="font-semibold text-ink">
                {isGu ? 'અંદાજિત વાર્ષિક ટેક્સ બચત' : 'Estimated annual tax saved'}
              </span>
              <span className="font-numeric font-extrabold text-income">
                {privacyMode ? '₹•••••' : '+₹1,05,300 / yr'}
              </span>
            </div>
          </div>
        )}

        {activeIndex === 4 && (
          <div
            className="wdw-hero-vault wdw-panel-reveal p-5 sm:p-6"
            aria-label={slidesMeta[4].title}
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-white/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{slidesMeta[4].tab}</span>
            </div>
            <h2 className="mt-3 text-lg font-bold tracking-tight text-white sm:text-xl">
              {t('pub.heroSlides.s5Title')}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-200 sm:text-sm">
              {t('pub.heroSlides.s5Desc')}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  title: isGu ? 'બેંક અને FD નોમિની ચકાસણી' : 'Bank & FD Nominee Audit',
                  meta: isGu ? '૪ માંથી ૪ ખાતા સુરક્ષિત' : '4 / 4 accounts verified',
                },
                {
                  title: isGu ? 'ટર્મ અને હેલ્થ વીમા કવર' : 'Term & Health Cover Gap',
                  meta: isGu ? '₹1.5 કરોડ કવર · સક્રિય' : '₹1.5 Cr cover · Active',
                },
                {
                  title: isGu ? 'મ્યુચ્યુઅલ ફંડ અને SIP ફોલિયો' : 'SIP & Demat Folios',
                  meta: isGu ? 'નોમિની સાથે નોંધાયેલ' : 'Nominees linked & indexed',
                },
                {
                  title: isGu ? '૧-ક્લિક પ્રિન્ટ પરિવાર બુકલેટ' : '1-Click Printable Binder',
                  meta: isGu ? 'ઑફલાઇન PDF / JSON બેકઅપ' : 'Offline PDF & JSON backup',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-white/8 p-3"
                >
                  <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-bold text-white">{item.title}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-300">{item.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Accessible Controls Row: Prev/Next Arrows + Numbered Dots + Slide Counter */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          {slidesMeta.map((slide, idx) => {
            const isCurrent = activeIndex === idx;
            return (
              <button
                key={slide.title}
                type="button"
                onClick={() => goTo(idx, true)}
                aria-label={t('pub.heroSlides.dotAria', { num: idx + 1, title: slide.tab })}
                aria-current={isCurrent ? 'true' : undefined}
                className="inline-flex min-h-[44px] min-w-[32px] items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span
                  className={`block h-2 rounded-full transition-all ${
                    isCurrent ? 'w-7 bg-primary dark:bg-accent' : 'w-2 bg-line hover:bg-muted'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-numeric mr-1 text-xs font-semibold text-muted">
            {activeIndex + 1} / {SLIDE_COUNT}
          </span>
          <button
            type="button"
            onClick={goPrev}
            aria-label={t('pub.heroSlides.prevAria')}
            className="wdw-btn-secondary inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => goNext(true)}
            aria-label={t('pub.heroSlides.nextAria')}
            className="wdw-btn-secondary inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
