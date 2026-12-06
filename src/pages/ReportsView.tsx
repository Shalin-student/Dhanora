import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  computeCategorySpending,
  computeMonthlySummary,
  shiftMonth,
} from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { exportTransactionsToCsv } from '../utils/csv';
import {
  computeFinancialYearSummary,
  exportFinancialYearCaCsv,
  getIndianFinancialYear,
} from '../utils/financialYear';
import { computeNetWorthHistory } from '../utils/wealth';
import { NetWorthHistoryChart } from '../components/Charts';
import { useI18n } from '../i18n/useI18n';

export const ReportsView: React.FC = () => {
  const { state, selectedMonth, selectedMemberId, openLedgerForCategory } = useFinance();
  const { baseCurrency, privacyMode } = state.settings;
  const { language, t, formatMonth, catName, entityText } = useI18n();
  const defaultFy = getIndianFinancialYear(selectedMonth);
  const [selectedFyStart, setSelectedFyStart] = useState<number>(defaultFy.startYear);
  const fySummary = useMemo(
    () => computeFinancialYearSummary(state, selectedFyStart, selectedMemberId),
    [state, selectedFyStart, selectedMemberId]
  );
  const fyOptions = [defaultFy.startYear, defaultFy.startYear - 1, defaultFy.startYear - 2];
  const netWorthHistory = computeNetWorthHistory(state, selectedMonth, 6, language);

  const summary = computeMonthlySummary(state.transactions, selectedMonth, selectedMemberId);
  const expCategories = computeCategorySpending(
    state.transactions,
    state.categories,
    selectedMonth,
    'expense',
    selectedMemberId
  );
  const incCategories = computeCategorySpending(
    state.transactions,
    state.categories,
    selectedMonth,
    'income',
    selectedMemberId
  );

  // Build daily spend map for selectedMonth heatmap
  const [yr, mo] = selectedMonth.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const dailySpend = new Map<number, number>();
  for (const tx of state.transactions) {
    if (!tx.date.startsWith(selectedMonth) || tx.type !== 'expense') continue;
    if (selectedMemberId !== 'all' && tx.memberId !== selectedMemberId) continue;
    const day = Number(tx.date.slice(8, 10));
    dailySpend.set(day, (dailySpend.get(day) ?? 0) + tx.baseAmount);
  }
  const maxDaySpend = Math.max(...Array.from(dailySpend.values()), 1);

  // Tag breakdown
  const tagTotals = new Map<string, number>();
  for (const tx of state.transactions) {
    if (!tx.date.startsWith(selectedMonth) || tx.type !== 'expense') continue;
    if (selectedMemberId !== 'all' && tx.memberId !== selectedMemberId) continue;
    for (const tag of tx.tags) {
      tagTotals.set(tag, (tagTotals.get(tag) ?? 0) + tx.baseAmount);
    }
  }
  const topTags = Array.from(tagTotals.entries()).sort((a, b) => b[1] - a[1]);

  // 6-month summary table
  const annualRows = Array.from({ length: 6 }, (_, i) => {
    const mKey = shiftMonth(selectedMonth, i - 5);
    return computeMonthlySummary(state.transactions, mKey, selectedMemberId);
  });

  const handleDownloadMonthlyCsv = () => {
    const monthTxs = state.transactions.filter((tx) => tx.date.startsWith(selectedMonth));
    const csv = exportTransactionsToCsv(
      monthTxs,
      state.categories,
      state.accounts,
      state.members,
      language
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `family-statement-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadFyCaCsv = () => {
    const csv = exportFinancialYearCaCsv(
      fySummary,
      entityText(state.settings.householdName),
      baseCurrency,
      language
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dhanora-ca-summary-${fySummary.range.label.replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-[#f2f5f3]">
            {t('rep.title')}
          </h1>
          <p className="text-sm text-[#404944] dark:text-[#707974]">
            {t('rep.subtitle', { month: formatMonth(selectedMonth) })}
          </p>
        </div>

        <div className="no-print flex gap-2">
          <button
            type="button"
            onClick={handleDownloadMonthlyCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#bfc9c3]/60 bg-white px-3.5 py-2 text-xs font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3]"
          >
            <Download className="h-4 w-4" />
            {t('tx.exportCsv')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#043D2E]"
          >
            <Printer className="h-4 w-4" />
            {t('rep.printStatement')}
          </button>
        </div>
      </div>

      {/* Daily Spend Heatmap */}
      <div className="wdw-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#18201d] dark:text-white">
              {t('rep.heatmapTitle', { month: formatMonth(selectedMonth) })}
            </h2>
          </div>
          <span className="text-xs text-[#404944]">
            {t('rep.heatmapSub')}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:grid-cols-10">
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const val = dailySpend.get(day) ?? 0;
            const intensity = val / maxDaySpend;
            const bgClass =
              val === 0
                ? 'bg-[#b0f0d6]/35 text-[#064E3B] dark:bg-emerald-950/30 dark:text-emerald-300'
                : intensity > 0.65
                ? 'bg-[#ba1a1a] text-white'
                : intensity > 0.3
                ? 'bg-amber-400 text-slate-950'
                : 'bg-[#9cf2e8]/45 text-[#003430] dark:bg-[#004d47]/50 dark:text-[#b0f0d6]';

            return (
              <div
                key={day}
                className={`rounded-xl p-2 text-center ${bgClass}`}
                title={t('rep.dayTitle', {
                  day,
                  amt: formatMoney(val, baseCurrency, privacyMode),
                })}
              >
                <div className="text-[10px] font-bold opacity-80">{t('rep.dayN', { day })}</div>
                <div className="mt-0.5 truncate text-[11px] font-extrabold">
                  {val === 0
                    ? formatMoney(0, baseCurrency, privacyMode, true)
                    : formatMoney(val, baseCurrency, privacyMode, true)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Statement Summary + Tag Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="wdw-card p-5">
          <h2 className="mb-4 text-base font-bold text-[#18201d] dark:text-white">
            {t('rep.breakdownTitle')}
          </h2>
          <div className="mb-4 grid grid-cols-3 gap-3 rounded-xl bg-[#f2ede3] p-3 text-center dark:bg-[#1b2925]">
            <div>
              <div className="text-[11px] text-[#404944]">{t('rep.totalIncome')}</div>
              <div className="text-sm font-bold text-[#10B981]">
                {formatMoney(summary.income, baseCurrency, privacyMode)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#404944]">{t('rep.totalSpend')}</div>
              <div className="text-sm font-bold text-[#ba1a1a]">
                {formatMoney(summary.expense, baseCurrency, privacyMode)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#404944]">{t('rep.saved')}</div>
              <div className="text-sm font-bold text-[#0F766E]">
                {formatMoney(summary.netSavings, baseCurrency, privacyMode)} ({summary.savingsRate}%)
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase text-[#707974]">
              {t('rep.incomeSources')}
            </h3>
            {incCategories
              .filter((c) => c.spent > 0)
              .map((c) => (
                <button
                  key={c.category.id}
                  type="button"
                  onClick={() =>
                    openLedgerForCategory(c.category.id, {
                      view: 'reports',
                      month: selectedMonth,
                      memberId: selectedMemberId,
                      categoryId: c.category.id,
                      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
                    })
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
                >
                  <span className="flex items-center gap-1.5 font-medium text-[#18201d] dark:text-[#f2f5f3]">
                    <span>{c.category.icon}</span>
                    <span>{catName(c.category)}</span>
                  </span>
                  <span className="font-numeric inline-flex items-center gap-1 font-bold text-[#10B981]">
                    +{formatMoney(c.spent, baseCurrency, privacyMode)}
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </span>
                </button>
              ))}

            <h3 className="pt-3 text-xs font-bold uppercase text-[#707974]">
              {t('rep.expenseCategories')}
            </h3>
            {expCategories
              .filter((c) => c.spent > 0)
              .map((c) => (
                <button
                  key={c.category.id}
                  type="button"
                  onClick={() =>
                    openLedgerForCategory(c.category.id, {
                      view: 'reports',
                      month: selectedMonth,
                      memberId: selectedMemberId,
                      categoryId: c.category.id,
                      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
                    })
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
                >
                  <span className="flex items-center gap-1.5 font-medium text-[#18201d] dark:text-[#f2f5f3]">
                    <span>{c.category.icon}</span>
                    <span>{catName(c.category)}</span>
                  </span>
                  <span className="font-numeric inline-flex items-center gap-1 font-bold text-[#18201d] dark:text-white">
                    {formatMoney(c.spent, baseCurrency, privacyMode)}
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </span>
                </button>
              ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="wdw-card p-5">
            <h2 className="mb-3 text-base font-bold text-[#18201d] dark:text-white">
              {t('rep.tagTitle')}
            </h2>
            {topTags.length === 0 ? (
              <p className="text-xs text-[#404944]">{t('rep.noTags')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {topTags.map(([tag, amt]) => (
                  <div
                    key={tag}
                    className="rounded-xl border border-[#bfc9c3]/60 bg-[#f2ede3] px-3 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                  >
                    <span className="font-semibold text-[#0F766E] dark:text-[#6ac0b6]">#{tag}</span>{' '}
                    <span className="font-bold">
                      {formatMoney(amt, baseCurrency, privacyMode)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="wdw-card p-5">
            <h2 className="mb-3 text-base font-bold text-[#18201d] dark:text-white">
              {t('rep.ledger6MoTitle')}
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#bfc9c3]/60 text-[11px] text-[#404944] dark:border-[#24342f]">
                <tr>
                  <th className="py-2">{t('rep.thMonth')}</th>
                  <th className="py-2 text-right">{t('rep.thIncome')}</th>
                  <th className="py-2 text-right">{t('rep.thExpense')}</th>
                  <th className="py-2 text-right">{t('rep.thNet')}</th>
                  <th className="py-2 text-right">{t('rep.thRate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
                {annualRows.map((row) => (
                  <tr key={row.month}>
                    <td className="py-2 font-semibold">{formatMonth(row.month)}</td>
                    <td className="py-2 text-right text-[#10B981]">
                      {formatMoney(row.income, baseCurrency, privacyMode)}
                    </td>
                    <td className="py-2 text-right text-[#ba1a1a]">
                      {formatMoney(row.expense, baseCurrency, privacyMode)}
                    </td>
                    <td className="py-2 text-right font-bold">
                      {formatMoney(row.netSavings, baseCurrency, privacyMode)}
                    </td>
                    <td className="py-2 text-right text-[#404944]">{row.savingsRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="wdw-card p-5">
            <h2 className="mb-3 text-base font-bold text-[#18201d] dark:text-white">
              {t('rep.netWorth6MoTitle')}
            </h2>
            <NetWorthHistoryChart
              points={netWorthHistory}
              currency={baseCurrency}
              privacyMode={privacyMode}
            />
          </div>
        </div>
      </div>

      {/* Indian Financial Year (Apr–Mar) CA / ITR Summary Packet */}
      <section className="wdw-ledger-sheet wdw-ledger-ruled print-break-inside-avoid p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e6dfd2] pb-4 dark:border-[#24342f]">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#003527] dark:text-[#8fd3bb]">
              <FileSpreadsheet className="h-4 w-4 text-[#d97706]" aria-hidden="true" />
              <span>
                {language === 'gu'
                  ? 'ભારતીય નાણાકીય વર્ષ (એપ્રિલ–માર્ચ) CA / ITR સારાંશ'
                  : 'Indian Financial Year (Apr–Mar) CA / ITR Summary'}
              </span>
            </div>
            <h2 className="font-editorial mt-1 text-xl font-semibold text-[#003527] dark:text-[#f2f5f3]">
              {fySummary.range.label} · {entityText(state.settings.householdName)}
            </h2>
            <p className="mt-0.5 text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu'
                ? `${fySummary.range.startDate} થી ${fySummary.range.endDate} · કુલ ${fySummary.transactionCount} વ્યવહારો`
                : `${fySummary.range.startDate} to ${fySummary.range.endDate} · ${fySummary.transactionCount} recorded entries`}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              aria-label={language === 'gu' ? 'નાણાકીય વર્ષ પસંદ કરો' : 'Select Financial Year'}
              value={selectedFyStart}
              onChange={(e) => setSelectedFyStart(Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-[#cfc7b8] bg-white px-3 py-1.5 text-xs font-semibold text-[#18201d] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3]"
            >
              {fyOptions.map((yr) => (
                <option key={yr} value={yr}>
                  FY {yr}-{String(yr + 1).slice(-2)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleDownloadFyCaCsv}
              className="wdw-btn-primary inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              {language === 'gu' ? 'FY CA CSV ડાઉનલોડ કરો' : 'Export FY CA CSV'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-[#e6dfd2] bg-[#f7f4ee] p-3.5 dark:border-[#24342f] dark:bg-[#15211e]">
            <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'વાર્ષિક આવક' : 'FY Income'}
            </div>
            <div className="font-numeric mt-1 text-base font-bold text-[#003527] dark:text-[#b0f0d6]">
              {formatMoney(fySummary.totalIncome, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e6dfd2] bg-[#f7f4ee] p-3.5 dark:border-[#24342f] dark:bg-[#15211e]">
            <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'વાર્ષિક ખર્ચ' : 'FY Expense'}
            </div>
            <div className="font-numeric mt-1 text-base font-bold text-[#904d00] dark:text-[#fde68a]">
              {formatMoney(fySummary.totalExpense, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e6dfd2] bg-[#f7f4ee] p-3.5 dark:border-[#24342f] dark:bg-[#15211e]">
            <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'ચોખ્ખી બચત' : 'FY Net Savings'}
            </div>
            <div className="font-numeric mt-1 text-base font-bold text-[#0F766E] dark:text-[#6ac0b6]">
              {formatMoney(fySummary.netSavings, baseCurrency, privacyMode)} ({fySummary.savingsRate}%)
            </div>
          </div>
          <div className="rounded-xl border border-[#e6dfd2] bg-[#f7f4ee] p-3.5 dark:border-[#24342f] dark:bg-[#15211e]">
            <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'વીમા પ્રીમિયમ (વાર્ષિક)' : 'Insurance Premiums'}
            </div>
            <div className="font-numeric mt-1 text-base font-bold text-[#18201d] dark:text-white">
              {formatMoney(fySummary.activeAnnualPremiums, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e6dfd2] bg-[#f7f4ee] p-3.5 dark:border-[#24342f] dark:bg-[#15211e]">
            <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'સક્રિય SIP (વાર્ષિક)' : 'Annualized SIPs'}
            </div>
            <div className="font-numeric mt-1 text-base font-bold text-[#18201d] dark:text-white">
              {formatMoney(fySummary.activeAnnualSipCommitment, baseCurrency, privacyMode)}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="label-caps mb-2 text-[#4a544f] dark:text-[#b7c4be]">
            {language === 'gu'
              ? 'કર-સંબંધિત મુખ્ય શ્રેણીઓ (CA સંદર્ભ માટે)'
              : 'Tax-Relevant Category Totals (For CA Review)'}
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {fySummary.taxBuckets.map((bucket) => (
              <div
                key={bucket.id}
                className="flex items-center justify-between rounded-xl border border-[#e6dfd2] bg-white px-3.5 py-2.5 text-xs dark:border-[#24342f] dark:bg-[#121c19]"
              >
                <div>
                  <div className="font-semibold text-[#18201d] dark:text-[#f2f5f3]">
                    {language === 'gu' ? bucket.labelGu : bucket.labelEn}
                  </div>
                  <div className="text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                    {bucket.sectionHint} ·{' '}
                    {language === 'gu' ? `${bucket.txCount} નોંધો` : `${bucket.txCount} entries`}
                  </div>
                </div>
                <div className="font-numeric text-sm font-bold text-[#003527] dark:text-[#b0f0d6]">
                  {formatMoney(bucket.total, baseCurrency, privacyMode)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
