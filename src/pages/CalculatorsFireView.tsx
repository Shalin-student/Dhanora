import React, { useMemo, useState } from 'react';
import { AlertCircle, Calculator, Flame, Home, Scale, Sparkles } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { formatMoney } from '../utils/currency';
import { computePortfolioSummary } from '../utils/portfolio';
import {
  compareIndianTaxRegimes,
  comparePrepayVsInvest,
  compareRentVsBuy,
  formatIndianScaleHint,
  simulateFirePlan,
} from '../utils/planners';
import { useI18n } from '../i18n/useI18n';

export type CalculatorTab = 'fire' | 'tax' | 'rent-buy' | 'prepay';

interface ParsedField {
  value: number;
  error: string | null;
}

function parseField(
  raw: string,
  opts: { min: number; max: number; fallback: number; language: 'en' | 'gu'; label: string }
): ParsedField {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return {
      value: opts.fallback,
      error:
        opts.language === 'gu'
          ? `${opts.label}: મૂલ્ય દાખલ કરો (${opts.min} થી ${opts.max}).`
          : `${opts.label}: enter a value between ${opts.min} and ${opts.max}.`,
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < opts.min || num > opts.max) {
    return {
      value: Math.min(opts.max, Math.max(opts.min, Number.isFinite(num) ? num : opts.fallback)),
      error:
        opts.language === 'gu'
          ? `${opts.label}: ${opts.min} થી ${opts.max} ની વચ્ચે હોવું જોઈએ.`
          : `${opts.label}: must be between ${opts.min} and ${opts.max}.`,
    };
  }
  return { value: num, error: null };
}

export const CalculatorsFireView: React.FC<{
  initialTab?: CalculatorTab;
  embedded?: boolean;
}> = ({ initialTab = 'fire', embedded = false }) => {
  const { state } = useFinance();
  const { language, t } = useI18n();
  const currency = embedded ? 'INR' : state.settings.baseCurrency;
  const privacy = embedded ? false : state.settings.privacyMode;
  const portfolio = useMemo(() => computePortfolioSummary(state), [state]);

  const [tab, setTab] = useState<CalculatorTab>(initialTab);

  // 1. FIRE State (string-backed so 0 / decimals / blank never silently snap back)
  const [curAgeRaw, setCurAgeRaw] = useState('34');
  const [retireAgeRaw, setRetireAgeRaw] = useState('50');
  const [monthlySpendRaw, setMonthlySpendRaw] = useState('65000');
  const [monthlySaveRaw, setMonthlySaveRaw] = useState('70000');
  const [curCorpusRaw, setCurCorpusRaw] = useState(
    String(embedded ? 2800000 : Math.max(50000, Math.round(portfolio.totalCurrentValue)))
  );
  const [fireReturnRaw, setFireReturnRaw] = useState('11');
  const [fireInflationRaw, setFireInflationRaw] = useState('6');
  const [postRetTaxRaw, setPostRetTaxRaw] = useState('12.5');

  const curAgeF = parseField(curAgeRaw, { min: 18, max: 75, fallback: 34, language, label: t('calc.curAge') });
  const retireAgeF = parseField(retireAgeRaw, {
    min: Math.min(80, curAgeF.value + 1),
    max: 80,
    fallback: Math.max(50, curAgeF.value + 1),
    language,
    label: t('calc.retireAge'),
  });
  const monthlySpendF = parseField(monthlySpendRaw, { min: 0, max: 100000000, fallback: 0, language, label: t('calc.monthlySpendToday') });
  const monthlySaveF = parseField(monthlySaveRaw, { min: 0, max: 100000000, fallback: 0, language, label: t('calc.monthlySave') });
  const curCorpusF = parseField(curCorpusRaw, { min: 0, max: 10000000000, fallback: 0, language, label: t('calc.curCorpus') });
  const fireReturnF = parseField(fireReturnRaw, { min: 0, max: 35, fallback: 11, language, label: t('calc.expectedReturnPct') });
  const fireInflationF = parseField(fireInflationRaw, { min: 0, max: 20, fallback: 6, language, label: t('calc.inflationPct') });
  const postRetTaxF = parseField(postRetTaxRaw, { min: 0, max: 45, fallback: 12.5, language, label: t('calc.postRetTaxPct') });

  const fireErrors = [
    curAgeF.error,
    retireAgeF.error,
    monthlySpendF.error,
    monthlySaveF.error,
    curCorpusF.error,
    fireReturnF.error,
    fireInflationF.error,
    postRetTaxF.error,
  ].filter(Boolean) as string[];

  const fireResult = useMemo(
    () =>
      simulateFirePlan({
        currentAge: curAgeF.value,
        retireAge: retireAgeF.value,
        lifeExpectancy: 90,
        currentCorpus: curCorpusF.value,
        monthlyInvestment: monthlySaveF.value,
        monthlyRetirementExpenseToday: monthlySpendF.value,
        inflationPct: fireInflationF.value,
        preRetireReturnPct: fireReturnF.value,
        postRetireReturnPct: Math.max(5.5, fireReturnF.value - 3),
        postRetireTaxPct: postRetTaxF.value,
      }),
    [
      curAgeF.value,
      retireAgeF.value,
      curCorpusF.value,
      monthlySaveF.value,
      monthlySpendF.value,
      fireInflationF.value,
      fireReturnF.value,
      postRetTaxF.value,
    ]
  );

  // 2. Old vs New Tax Regime State (FY 2026-27 INR)
  const [grossIncomeRaw, setGrossIncomeRaw] = useState('1800000');
  const [ded80CRaw, setDed80CRaw] = useState('150000');
  const [ded80DRaw, setDed80DRaw] = useState('50000');
  const [hraExRaw, setHraExRaw] = useState('240000');
  const [homeLoanIntRaw, setHomeLoanIntRaw] = useState('0');
  const [nps1BRaw, setNps1BRaw] = useState('50000');

  const grossIncomeF = parseField(grossIncomeRaw, { min: 0, max: 1000000000, fallback: 0, language, label: t('calc.grossIncome') });
  const ded80CF = parseField(ded80CRaw, { min: 0, max: 150000, fallback: 0, language, label: t('calc.sec80C') });
  const ded80DF = parseField(ded80DRaw, { min: 0, max: 100000, fallback: 0, language, label: t('calc.sec80D') });
  const hraExF = parseField(hraExRaw, { min: 0, max: 50000000, fallback: 0, language, label: t('calc.hraEx') });
  const homeLoanIntF = parseField(homeLoanIntRaw, { min: 0, max: 200000, fallback: 0, language, label: t('calc.sec24b') });
  const nps1BF = parseField(nps1BRaw, { min: 0, max: 50000, fallback: 0, language, label: t('calc.sec80CCD1B') });

  const taxErrors = [
    grossIncomeF.error,
    ded80CF.error,
    ded80DF.error,
    hraExF.error,
    homeLoanIntF.error,
    nps1BF.error,
  ].filter(Boolean) as string[];

  const taxResult = useMemo(
    () =>
      compareIndianTaxRegimes({
        annualGrossIncome: grossIncomeF.value,
        deduction80C: ded80CF.value,
        deduction80D: ded80DF.value,
        hraExemption: hraExF.value,
        homeLoanInterest24B: homeLoanIntF.value,
        nps80CCD1B: nps1BF.value,
        isSalaried: true,
      }),
    [grossIncomeF.value, ded80CF.value, ded80DF.value, hraExF.value, homeLoanIntF.value, nps1BF.value]
  );

  // 3. Rent vs Buy State
  const [homePriceRaw, setHomePriceRaw] = useState('9500000');
  const [downPctRaw, setDownPctRaw] = useState('20');
  const [loanRateRaw, setLoanRateRaw] = useState('8.6');
  const [loanYearsRaw, setLoanYearsRaw] = useState('20');
  const [monthlyRentRaw, setMonthlyRentRaw] = useState('35000');
  const [rentBuyYearsRaw, setRentBuyYearsRaw] = useState('12');

  const homePriceF = parseField(homePriceRaw, { min: 1000, max: 500000000, fallback: 9500000, language, label: t('calc.homePrice') });
  const downPctF = parseField(downPctRaw, { min: 0, max: 95, fallback: 20, language, label: t('calc.downPct') });
  const loanRateF = parseField(loanRateRaw, { min: 0, max: 30, fallback: 0, language, label: t('calc.loanRatePct') });
  const loanYearsF = parseField(loanYearsRaw, {
    min: 1,
    max: 40,
    fallback: 20,
    language,
    label: language === 'gu' ? 'લોન મુદત (વર્ષ)' : 'Loan Term (Years)',
  });
  const monthlyRentF = parseField(monthlyRentRaw, { min: 0, max: 10000000, fallback: 0, language, label: t('calc.monthlyRent') });
  const rentBuyYearsF = parseField(rentBuyYearsRaw, { min: 1, max: 40, fallback: 12, language, label: t('calc.horizonYrs') });

  const rentBuyErrors = [
    homePriceF.error,
    downPctF.error,
    loanRateF.error,
    loanYearsF.error,
    monthlyRentF.error,
    rentBuyYearsF.error,
  ].filter(Boolean) as string[];

  const rentBuyResult = useMemo(
    () =>
      compareRentVsBuy({
        homePrice: homePriceF.value,
        downPaymentPct: downPctF.value,
        loanRatePct: loanRateF.value,
        loanYears: loanYearsF.value,
        monthlyRent: monthlyRentF.value,
        rentGrowthPct: 6,
        homeAppreciationPct: 7,
        investmentReturnPct: 11,
        horizonYears: rentBuyYearsF.value,
      }),
    [
      homePriceF.value,
      downPctF.value,
      loanRateF.value,
      loanYearsF.value,
      monthlyRentF.value,
      rentBuyYearsF.value,
    ]
  );

  // 4. Prepay Loan vs Invest State
  const [loanBalRaw, setLoanBalRaw] = useState('4000000');
  const [loanAprRaw, setLoanAprRaw] = useState('8.75');
  const [remMonthsRaw, setRemMonthsRaw] = useState('180');
  const [extraSurplusRaw, setExtraSurplusRaw] = useState('15000');
  const [investReturnRaw, setInvestReturnRaw] = useState('11.5');

  const loanBalF = parseField(loanBalRaw, { min: 0, max: 500000000, fallback: 0, language, label: t('calc.loanBalance') });
  const loanAprF = parseField(loanAprRaw, { min: 0, max: 35, fallback: 0, language, label: t('calc.loanApr') });
  const remMonthsF = parseField(remMonthsRaw, { min: 1, max: 360, fallback: 12, language, label: t('calc.remMonths') });
  const extraSurplusF = parseField(extraSurplusRaw, { min: 0, max: 50000000, fallback: 0, language, label: t('calc.extraSurplus') });
  const investReturnF = parseField(investReturnRaw, { min: 0, max: 35, fallback: 0, language, label: t('calc.investCagr') });

  const prepayErrors = [
    loanBalF.error,
    loanAprF.error,
    remMonthsF.error,
    extraSurplusF.error,
    investReturnF.error,
  ].filter(Boolean) as string[];

  const prepayResult = useMemo(
    () =>
      comparePrepayVsInvest({
        outstandingLoan: loanBalF.value,
        loanAprPct: loanAprF.value,
        remainingMonths: remMonthsF.value,
        extraMonthlySurplus: extraSurplusF.value,
        expectedInvestReturnPct: investReturnF.value,
        investTaxDragPct: 12.5,
      }),
    [loanBalF.value, loanAprF.value, remMonthsF.value, extraSurplusF.value, investReturnF.value]
  );

  const renderFieldErrors = (errors: string[]) =>
    errors.length > 0 ? (
      <div
        role="alert"
        className="mb-4 flex items-start gap-2 rounded-xl border border-[#b42318]/30 bg-[#fee4e2] px-3.5 py-2.5 text-xs font-semibold text-[#7a271a] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>{errors[0]}</div>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {!embedded && (
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-[#f2f5f3]">
            {t('calc.title')}
          </h1>
          <p className="text-sm text-[#404944] dark:text-[#b7c4be]">{t('calc.subtitle')}</p>
        </div>
      )}

      {/* Calculator Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['fire', t('calc.tabFire'), Flame],
            ['tax', t('calc.tabTax'), Scale],
            ['rent-buy', t('calc.tabRentBuy'), Home],
            ['prepay', t('calc.tabPrepay'), Sparkles],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'border-[#064E3B] bg-[#064E3B] text-white shadow-xs'
                : 'border-[#bfc9c3]/60 bg-white text-[#18201d] hover:bg-[#f2ede3] dark:border-[#24342f] dark:bg-[#121c19] dark:text-[#f2f5f3]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: FIRE PLANNER */}
      {tab === 'fire' && (
        <div className="wdw-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#18201d] dark:text-white">
                {t('calc.fireHeading')}
              </h2>
              <p className="text-xs text-[#404944] dark:text-[#b7c4be]">{t('calc.fireDesc')}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                fireResult.isViableToLifeExpectancy
                  ? 'bg-[#b0f0d6]/35 text-[#064E3B] dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-[#FEF3C7] text-[#904d00] dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              {fireResult.isViableToLifeExpectancy
                ? t('calc.fireLastsBadge')
                : t('calc.fireRunsOutBadge', { age: fireResult.runsOutAge ?? 85 })}
            </span>
          </div>

          {renderFieldErrors(fireErrors)}

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.curAge')}
              </span>
              <input
                type="number"
                value={curAgeRaw}
                onChange={(e) => setCurAgeRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.retireAge')}
              </span>
              <input
                type="number"
                value={retireAgeRaw}
                onChange={(e) => setRetireAgeRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.monthlySpendToday')}
              </span>
              <input
                type="number"
                value={monthlySpendRaw}
                onChange={(e) => setMonthlySpendRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
              <span className="text-[10px] text-[#707974]">
                {formatIndianScaleHint(monthlySpendF.value, language)}
              </span>
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.monthlySave')}
              </span>
              <input
                type="number"
                value={monthlySaveRaw}
                onChange={(e) => setMonthlySaveRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
              <span className="text-[10px] text-[#707974]">
                {formatIndianScaleHint(monthlySaveF.value, language)}
              </span>
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.curCorpus')}
              </span>
              <input
                type="number"
                value={curCorpusRaw}
                onChange={(e) => setCurCorpusRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.expectedReturnPct')}
              </span>
              <input
                type="number"
                step="0.1"
                value={fireReturnRaw}
                onChange={(e) => setFireReturnRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.inflationPct')}
              </span>
              <input
                type="number"
                step="0.1"
                value={fireInflationRaw}
                onChange={(e) => setFireInflationRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.postRetTaxPct')}
              </span>
              <input
                type="number"
                step="0.1"
                value={postRetTaxRaw}
                onChange={(e) => setPostRetTaxRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f2ede3] p-3.5 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.fireTargetNeeded')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#18201d] dark:text-white">
                {formatMoney(fireResult.requiredFireCorpus, currency, privacy)}
              </div>
            </div>
            <div className="rounded-xl bg-[#f2ede3] p-3.5 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">
                {t('calc.fireProjectedAtAge', { age: retireAgeF.value })}
              </div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#003527] dark:text-emerald-400">
                {formatMoney(fireResult.corpusAtRetirement, currency, privacy)}
              </div>
            </div>
            <div className="rounded-xl bg-[#f2ede3] p-3.5 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.fireSurplusGap')}</div>
              <div
                className={`mt-1 font-numeric text-lg font-bold ${
                  fireResult.surplusAtRetirement >= 0
                    ? 'text-[#003527] dark:text-emerald-400'
                    : 'text-[#b42318] dark:text-rose-400'
                }`}
              >
                {fireResult.surplusAtRetirement >= 0 ? '+' : ''}
                {formatMoney(fireResult.surplusAtRetirement, currency, privacy)}
              </div>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-xl border border-[#e6dfd2] dark:border-[#24342f]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#f2ede3] text-[11px] font-bold uppercase text-[#404944] dark:bg-[#15211e] dark:text-[#b7c4be]">
                <tr>
                  <th className="px-3 py-2">{t('calc.thAge')}</th>
                  <th className="px-3 py-2">{t('calc.thPhase')}</th>
                  <th className="px-3 py-2 text-right">{t('calc.thCashflow')}</th>
                  <th className="px-3 py-2 text-right">{t('calc.thEndCorpus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
                {fireResult.rows
                  .filter(
                    (_, idx) =>
                      idx % 5 === 0 ||
                      idx === retireAgeF.value - curAgeF.value ||
                      idx === fireResult.rows.length - 1
                  )
                  .map((r) => (
                    <tr key={r.age}>
                      <td className="font-numeric px-3 py-1.5 font-bold">{r.age}</td>
                      <td className="px-3 py-1.5">
                        {r.phase === 'accumulate' ? t('calc.phaseSave') : t('calc.phaseRetire')}
                      </td>
                      <td
                        className={`font-numeric px-3 py-1.5 text-right font-semibold ${
                          r.annualCashflow >= 0 ? 'text-[#003527] dark:text-emerald-400' : 'text-[#b42318] dark:text-rose-400'
                        }`}
                      >
                        {r.annualCashflow >= 0 ? '+' : ''}
                        {formatMoney(r.annualCashflow, currency, privacy)}
                      </td>
                      <td className="font-numeric px-3 py-1.5 text-right font-bold">
                        {formatMoney(r.endCorpus, currency, privacy)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
            {language === 'gu'
              ? `ધારણા: 25× નિવૃત્તિ ખર્ચ (4% ઉપાડ નિયમ), જીવન અપેક્ષા 90 વર્ષ, નિવૃત્તિ પછી અંદાજિત વળતર ${Math.max(5.5, fireReturnF.value - 3).toFixed(1)}% − ${postRetTaxF.value}% ટેક્સ.`
              : `Assumptions: 25x inflation-adjusted retirement expense (4% SWR), horizon age 90, post-retirement return ${Math.max(5.5, fireReturnF.value - 3).toFixed(1)}% less ${postRetTaxF.value}% tax drag. Reviewed Dec 2026.`}
          </p>
        </div>
      )}

      {/* TAB 2: OLD VS NEW TAX REGIME (FY 2026-27) */}
      {tab === 'tax' && (
        <div className="wdw-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#18201d] dark:text-white">
                {t('calc.taxHeading')}
              </h2>
              <p className="text-xs text-[#404944] dark:text-[#b7c4be]">{t('calc.taxDesc')}</p>
            </div>
            <div className="rounded-xl bg-[#b0f0d6]/35 px-3.5 py-2 text-xs font-extrabold text-[#064E3B] dark:bg-emerald-950/50 dark:text-emerald-300">
              {taxResult.recommended === 'new'
                ? t('calc.taxWinnerNew', {
                    amt: formatMoney(taxResult.savings, 'INR', false),
                  })
                : taxResult.recommended === 'old'
                ? t('calc.taxWinnerOld', {
                    amt: formatMoney(taxResult.savings, 'INR', false),
                  })
                : t('calc.taxEqual')}
            </div>
          </div>

          {renderFieldErrors(taxErrors)}

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.grossIncome')}</span>
              <div>
                <input
                  type="number"
                  aria-label={t('calc.grossIncome')}
                  value={grossIncomeRaw}
                  onChange={(e) => setGrossIncomeRaw(e.target.value)}
                  className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                />
                <span className="mt-0.5 block text-[10px] text-[#707974]">
                  {formatIndianScaleHint(grossIncomeF.value, language)}
                </span>
              </div>
            </label>
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.sec80C')}</span>
              <div>
                <input
                  type="number"
                  value={ded80CRaw}
                  onChange={(e) => setDed80CRaw(e.target.value)}
                  className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                />
                <span className="mt-0.5 block text-[10px] text-transparent" aria-hidden="true">
                  -
                </span>
              </div>
            </label>
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.sec80D')}</span>
              <div>
                <input
                  type="number"
                  value={ded80DRaw}
                  onChange={(e) => setDed80DRaw(e.target.value)}
                  className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                />
                <span className="mt-0.5 block text-[10px] text-transparent" aria-hidden="true">
                  -
                </span>
              </div>
            </label>
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.hraEx')}</span>
              <input
                type="number"
                value={hraExRaw}
                onChange={(e) => setHraExRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.sec24b')}</span>
              <input
                type="number"
                value={homeLoanIntRaw}
                onChange={(e) => setHomeLoanIntRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="flex flex-col justify-between text-xs">
              <span className="mb-1 block font-semibold">{t('calc.sec80CCD1B')}</span>
              <input
                type="number"
                value={nps1BRaw}
                onChange={(e) => setNps1BRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              className={`rounded-xl border p-4 ${
                taxResult.recommended === 'new'
                  ? 'border-emerald-400 bg-[#b0f0d6]/30 dark:border-emerald-800 dark:bg-emerald-950/20'
                  : 'border-[#bfc9c3]/60 dark:border-[#24342f]'
              }`}
            >
              <div className="text-xs font-bold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.newRegimeLabel')}
              </div>
              <div className="font-numeric mt-1 text-2xl font-bold text-[#18201d] dark:text-white">
                {formatMoney(taxResult.newRegimeTax, 'INR', false)}
              </div>
              <div className="mt-1 text-[11px] text-[#404944] dark:text-[#b7c4be]">
                {t('calc.taxableLine', {
                  taxable: formatMoney(taxResult.newRegimeTaxableIncome, 'INR', false),
                  rate: taxResult.effectiveNewRatePct,
                })}
              </div>
            </div>
            <div
              className={`rounded-xl border p-4 ${
                taxResult.recommended === 'old'
                  ? 'border-emerald-400 bg-[#b0f0d6]/30 dark:border-emerald-800 dark:bg-emerald-950/20'
                  : 'border-[#bfc9c3]/60 dark:border-[#24342f]'
              }`}
            >
              <div className="text-xs font-bold text-[#404944] dark:text-[#bfc9c3]">
                {t('calc.oldRegimeLabel')}
              </div>
              <div className="font-numeric mt-1 text-2xl font-bold text-[#18201d] dark:text-white">
                {formatMoney(taxResult.oldRegimeTax, 'INR', false)}
              </div>
              <div className="mt-1 text-[11px] text-[#404944] dark:text-[#b7c4be]">
                {t('calc.taxableLine', {
                  taxable: formatMoney(taxResult.oldRegimeTaxableIncome, 'INR', false),
                  rate: taxResult.effectiveOldRatePct,
                })}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
            {language === 'gu'
              ? 'ધારણા: પગારદાર વ્યક્તિ (FY 2026–27). નવી વ્યવસ્થા: ₹75,000 સ્ટાન્ડર્ડ ડિડક્શન + ₹12L સુધી 87A રિબેટ + માર્જિનલ રિલીફ. જૂની વ્યવસ્થા: ₹50,000 સ્ટાન્ડર્ડ ડિડક્શન + 80C/80D/HRA/24(b). 4% સેસ સહિત.'
              : 'Assumptions: Salaried individual (FY 2026-27). New Regime: ₹75,000 std deduction + Sec 87A rebate up to ₹12L taxable with marginal relief. Old Regime: ₹50,000 std deduction + capped 80C/80D/24(b)/80CCD(1B). Includes 4% cess. Reviewed Dec 2026.'}
          </p>
        </div>
      )}

      {/* TAB 3: RENT VS BUY */}
      {tab === 'rent-buy' && (
        <div className="wdw-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#18201d] dark:text-white">
              {t('calc.rentBuyHeading')}
            </h2>
            <span className="font-numeric rounded-full bg-[#f2ede3] px-3 py-1 text-[11px] font-semibold text-[#404944] dark:bg-[#1b2925] dark:text-[#bfc9c3]">
              {language === 'gu'
                ? `મુદત: ${rentBuyResult.loanTermMonths} માસિક હપ્તા (${loanYearsF.value} વર્ષ)`
                : `Term: ${rentBuyResult.loanTermMonths} monthly payments (${loanYearsF.value} yrs)`}
            </span>
          </div>

          {renderFieldErrors(rentBuyErrors)}

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.homePrice')}</span>
              <input
                type="number"
                value={homePriceRaw}
                onChange={(e) => setHomePriceRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.downPct')}</span>
              <input
                type="number"
                step="0.5"
                value={downPctRaw}
                onChange={(e) => setDownPctRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.loanRatePct')}</span>
              <input
                type="number"
                step="0.1"
                value={loanRateRaw}
                onChange={(e) => setLoanRateRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">
                {language === 'gu' ? 'લોન મુદત (વર્ષ)' : 'Loan Term (Years)'}
              </span>
              <input
                type="number"
                value={loanYearsRaw}
                onChange={(e) => setLoanYearsRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.monthlyRent')}</span>
              <input
                type="number"
                value={monthlyRentRaw}
                onChange={(e) => setMonthlyRentRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.horizonYrs')}</span>
              <input
                type="number"
                value={rentBuyYearsRaw}
                onChange={(e) => setRentBuyYearsRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-[#f2ede3] p-4 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.estMonthlyEmi')}</div>
              <div className="mt-1 font-numeric text-lg font-bold">
                {formatMoney(rentBuyResult.monthlyEmi, currency, privacy)}
              </div>
              {loanRateF.value === 0 && (
                <div className="mt-1 text-[11px] font-semibold text-[#003527] dark:text-[#b0f0d6]">
                  {language === 'gu'
                    ? '0% વ્યાજ-મુક્ત લોન: મૂળ રકમ ÷ હપ્તા'
                    : '0% interest-free loan: principal ÷ payments'}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-[#f2ede3] p-4 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.buyNetWealth')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#0F766E]">
                {formatMoney(rentBuyResult.buyNetWealth, currency, privacy)}
              </div>
            </div>
            <div className="rounded-xl bg-[#b0f0d6]/30 p-4 dark:bg-emerald-950/30">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.rentNetWealth')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#003527] dark:text-emerald-400">
                {formatMoney(rentBuyResult.rentNetWealth, currency, privacy)}
              </div>
              <div className="mt-1 text-[11px] font-bold">
                {rentBuyResult.winner === 'buy'
                  ? t('calc.buyAheadBy', { amt: formatMoney(rentBuyResult.difference, currency, privacy) })
                  : t('calc.rentAheadBy', { amt: formatMoney(rentBuyResult.difference, currency, privacy) })}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
            {language === 'gu'
              ? 'ધારણા: 6% સ્ટેમ્પ ડ્યુટી + 1%/વર્ષ જાળવણી, 6% વાર્ષિક ભાડું વધારો, 7% ઘર મૂલ્ય વૃદ્ધિ, 11% રોકાણ વળતર. 0% વ્યાજદરે EMI બરાબર મૂળ રકમ ÷ કુલ માસિક હપ્તા.'
              : 'Assumptions: 6% stamp duty saved if renting, 1%/yr home maintenance, 6%/yr rent escalation, 7%/yr home appreciation, 11%/yr portfolio return. Interest-free (0%) divides principal cleanly by total payments. Reviewed Dec 2026.'}
          </p>
        </div>
      )}

      {/* TAB 4: PREPAY LOAN VS INVEST */}
      {tab === 'prepay' && (
        <div className="wdw-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#18201d] dark:text-white">
              {t('calc.prepayHeading')}
            </h2>
            <span className="rounded-full bg-[#b0f0d6]/35 px-3 py-1 text-xs font-bold text-[#064E3B] dark:bg-emerald-950/50 dark:text-emerald-300">
              <Calculator className="mr-1 inline h-3.5 w-3.5" />
              {prepayResult.recommended === 'invest'
                ? t('calc.winnerInvest')
                : t('calc.winnerPrepay')}
            </span>
          </div>

          {renderFieldErrors(prepayErrors)}

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.loanBalance')}</span>
              <input
                type="number"
                value={loanBalRaw}
                onChange={(e) => setLoanBalRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.loanApr')}</span>
              <input
                type="number"
                step="0.1"
                value={loanAprRaw}
                onChange={(e) => setLoanAprRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.remMonths')}</span>
              <input
                type="number"
                value={remMonthsRaw}
                onChange={(e) => setRemMonthsRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.extraSurplus')}</span>
              <input
                type="number"
                value={extraSurplusRaw}
                onChange={(e) => setExtraSurplusRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">{t('calc.investCagr')}</span>
              <input
                type="number"
                step="0.1"
                value={investReturnRaw}
                onChange={(e) => setInvestReturnRaw(e.target.value)}
                className="font-numeric w-full rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-[#f2ede3] p-4 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.interestSavedPrepay')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#0F766E]">
                {formatMoney(prepayResult.interestSaved, currency, privacy)}
              </div>
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">
                {t('calc.monthsTrimmed', { m: prepayResult.monthsSaved })}
              </div>
            </div>
            <div className="rounded-xl bg-[#f2ede3] p-4 dark:bg-[#1b2925]">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.postTaxInvestGains')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#003527] dark:text-emerald-400">
                {formatMoney(prepayResult.postTaxInvestGain, currency, privacy)}
              </div>
            </div>
            <div className="rounded-xl bg-[#b0f0d6]/30 p-4 dark:bg-emerald-950/30">
              <div className="text-[11px] text-[#404944] dark:text-[#b7c4be]">{t('calc.netAdvantage')}</div>
              <div className="mt-1 font-numeric text-lg font-bold text-[#064E3B] dark:text-emerald-300">
                +{formatMoney(prepayResult.netAdvantage, currency, privacy)}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
            {language === 'gu'
              ? 'ધારણા: રોકાણ નફા પર 12.5% LTCG ટેક્સ બાદ કર્યા પછી સરખામણી, મહિને ચક્રવૃદ્ધિ. Reviewed Dec 2026.'
              : 'Assumptions: Monthly compounding of surplus with 12.5% LTCG tax drag applied on equity gains over remaining loan tenure. Reviewed Dec 2026.'}
          </p>
        </div>
      )}

      {/* Documented Planning Assumptions Footnote (EN / GU) */}
      <aside className="rounded-2xl border border-[#d7cfc2] bg-[#f2ede3]/70 p-4 text-xs leading-relaxed text-[#4a544f] dark:border-[#2a3b35] dark:bg-[#15211e]/80 dark:text-[#b7c4be]">
        <div className="font-semibold text-[#003527] dark:text-[#b0f0d6]">
          {language === 'gu'
            ? 'ગણતરીની ધારણાઓ (FY 2026–27 અને આયોજન નોંધ)'
            : 'Model Assumptions (FY 2026–27 & Planning Notes)'}
        </div>
        <p className="mt-1">
          {language === 'gu'
            ? '• નવી કર વ્યવસ્થા (FY 2026–27): પગારદાર માટે ₹75,000 સ્ટાન્ડર્ડ ડિડક્શન, ₹12 લાખ કરપાત્ર આવક સુધી સેક્શન 87A રિબેટ, માર્જિનલ રિલીફ અને 4% આરોગ્ય-શિક્ષણ સેસ. • જૂની કર વ્યવસ્થા: ₹50,000 સ્ટાન્ડર્ડ ડિડક્શન, 80C (મહત્તમ ₹1.5L), 80D (₹1L), 24(b) (₹2L), 80CCD(1B) (₹50k) અને ₹5L સુધી 87A રિબેટ. • FIRE, ભાડું વિ. ખરીદી અને લોન પ્રીપેમેન્ટ ગણતરીઓ શૈક્ષણિક અંદાજો છે — ફાઇલિંગ પહેલાં CA ની સલાહ લો.'
            : '• New Regime (FY 2026–27): ₹75,000 salaried standard deduction, Section 87A rebate up to ₹12L taxable income with marginal relief, plus 4% Health & Education Cess. • Old Regime: ₹50,000 standard deduction, statutory caps for 80C (₹1.5L), 80D (₹1L), 24(b) (₹2L), 80CCD(1B) (₹50k), and 87A rebate up to ₹5L. • FIRE, Rent vs Buy, and Prepay vs Invest outputs are educational projections using real inflation-adjusted compounding; verify tax filings with a qualified CA.'}
        </p>
      </aside>
    </div>
  );
};
