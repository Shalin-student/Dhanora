import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileImage,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  compute503020Breakdown,
  computeCategoryEntries,
  computeCategorySpending,
  computeFinancialHealthScore,
  computeMemberSummaries,
  computeMonthlySummary,
  computeNetWorth,
  formatMonthLabel,
  shiftMonth,
  todayISO,
} from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { detectFinancialAnomalies } from '../utils/automation';
import { filterGoalsForActor } from '../utils/permissions';
import {
  computeBudgetPace,
  computeCashflowForecast,
  computeCategoryEnvelopesWithRollover,
} from '../utils/forecast';
import { computeNetWorthHistory } from '../utils/wealth';
import { computePortfolioSummary, computeWealthProjection } from '../utils/portfolio';
import { CashflowChart, CashflowForecastChart, CategoryDonutChart } from '../components/Charts';
import { StarterTemplatesModal } from '../components/StarterTemplatesModal';
import { HouseholdAvatarStack, MemberRoleAvatar } from '../components/WdwPrimitives';
import { useI18n } from '../i18n/useI18n';
import { localizeShortDay } from '../i18n/localize';
import { useModalA11y } from '../hooks/useModalA11y';

export const DashboardView: React.FC = () => {
  const {
    state,
    authSession,
    activeProfile,
    roleCapabilities,
    selectedMonth,
    setSelectedMonth,
    selectedMemberId,
    setActiveView,
    openQuickAdd,
    openReceiptPreview,
    postRecurringDue,
    updateSettings,
    resetSampleDemo,
    leaveSampleToSignup,
    signOut,
    lastSaveNotice,
    dismissLastSaveNotice,
    openLedgerForCategory,
    restoringOverviewCategoryId,
    consumeRestoringOverviewCategoryId,
  } = useFinance();
  const {
    language,
    t,
    formatMonth,
    catName,
    memName,
    accName,
    entityText,
    freqLabel,
  } = useI18n();

  const [forecastScope, setForecastScope] = useState<'checking' | 'liquid'>('checking');
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(() => restoringOverviewCategoryId);
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 1024;
  });

  useEffect(() => {
    if (restoringOverviewCategoryId) {
      setSelectedCategoryId(restoringOverviewCategoryId);
      consumeRestoringOverviewCategoryId();
    }
  }, [restoringOverviewCategoryId, consumeRestoringOverviewCategoryId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const closeCategoryDetail = useCallback(() => setSelectedCategoryId(null), []);
  const mobileCategoryDialogRef = useModalA11y(
    Boolean(!isDesktop && selectedCategoryId),
    closeCategoryDetail
  );

  const { baseCurrency, privacyMode } = state.settings;
  const summary = computeMonthlySummary(state.transactions, selectedMonth, selectedMemberId);
  const prevSummary = computeMonthlySummary(
    state.transactions,
    shiftMonth(selectedMonth, -1),
    selectedMemberId
  );
  const netWorth = computeNetWorth(state);
  const portfolio = computePortfolioSummary(state);
  const proj10Yr = computeWealthProjection({
    startingCorpus: portfolio.totalCurrentValue,
    monthlySip: portfolio.activeMonthlySip,
    annualReturnPct: portfolio.weightedExpectedReturnPct,
    years: 10,
    language,
  });
  const catSpending = computeCategorySpending(
    state.transactions,
    state.categories,
    selectedMonth,
    'expense',
    selectedMemberId
  );
  const rule503020 = compute503020Breakdown(
    state.transactions,
    state.categories,
    selectedMonth,
    selectedMemberId
  );
  const health = computeFinancialHealthScore(state, selectedMonth, language);
  const memberSummaries = computeMemberSummaries(
    state.members,
    state.transactions,
    selectedMonth
  );

  // 6-month trend ending at selectedMonth
  const trendData = [-5, -4, -3, -2, -1, 0].map((offset) => {
    const mKey = shiftMonth(selectedMonth, offset);
    const s = computeMonthlySummary(state.transactions, mKey, selectedMemberId);
    return {
      label: formatMonthLabel(mKey, language).split(' ')[0],
      income: s.income,
      expense: s.expense,
      net: s.netSavings,
    };
  });

  const upcomingBills = state.recurring
    .filter((r) => r.isActive)
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .slice(0, 4);

  const recentTransactions = state.transactions
    .filter(
      (tx) =>
        tx.date.startsWith(selectedMonth) &&
        (selectedMemberId === 'all' || tx.memberId === selectedMemberId)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const incomeDelta =
    prevSummary.income > 0
      ? Math.round(((summary.income - prevSummary.income) / prevSummary.income) * 100)
      : 0;
  const expenseDelta =
    prevSummary.expense > 0
      ? Math.round(((summary.expense - prevSummary.expense) / prevSummary.expense) * 100)
      : 0;

  const today = todayISO();

  const selectedCategoryRow = useMemo(
    () => catSpending.find((c) => c.category.id === selectedCategoryId) ?? null,
    [catSpending, selectedCategoryId]
  );

  const selectedCategoryEntries = useMemo(() => {
    if (!selectedCategoryRow) return [];
    return computeCategoryEntries(
      state.transactions,
      selectedMonth,
      selectedCategoryRow.category.id,
      'expense',
      selectedMemberId
    );
  }, [state.transactions, selectedMonth, selectedCategoryRow, selectedMemberId]);

  const membersById = useMemo(
    () => new Map(state.members.map((m) => [m.id, m])),
    [state.members]
  );

  const topQuickCategories = useMemo(
    () => catSpending.filter((c) => c.spent > 0).slice(0, 3),
    [catSpending]
  );

  // Scoped child/dependent dashboard (hides household salaries, mortgage, net worth, & brokerage)
  if (roleCapabilities.isDependent) {
    const myAllowance = activeProfile.monthlyAllowance;
    const myRemaining = Number((myAllowance - summary.expense).toFixed(2));
    const myUsedPct = myAllowance > 0 ? Math.min(100, Math.round((summary.expense / myAllowance) * 100)) : 0;
    const myGoals = filterGoalsForActor(state.goals, activeProfile);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-[#f2f5f3]">
              {t('dash.depHeading', {
                avatar: activeProfile.avatar,
                name: memName(activeProfile),
              })}
            </h1>
            <p className="text-sm text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.depSubtitle', { month: formatMonth(selectedMonth) })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openQuickAdd(null)}
            className="wdw-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            {t('dash.logMySpend')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="wdw-hero-vault p-6">
            <div className="label-caps text-[#A7F3D0]">
              {t('dash.monthlyAllowance')}
            </div>
            <div className="font-numeric mt-2 text-2xl font-bold text-white">
              {formatMoney(myAllowance, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="wdw-card p-6">
            <div className="label-caps text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.spentThisMonth')}
            </div>
            <div className="font-numeric mt-2 text-2xl font-bold text-[#904d00] dark:text-[#fe932c]">
              {formatMoney(summary.expense, baseCurrency, privacyMode)}
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#e8e1d5] dark:bg-[#1b2925]">
              <div
                className={`h-full rounded-full ${myUsedPct > 95 ? 'bg-[#ba1a1a]' : 'bg-[#D97706]'}`}
                style={{ width: `${myUsedPct}%` }}
              />
            </div>
          </div>
          <div className="wdw-card p-6">
            <div className="label-caps text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.allowanceRemaining')}
            </div>
            <div
              className={`font-numeric mt-2 text-2xl font-bold ${
                myRemaining >= 0
                  ? 'text-[#10B981]'
                  : 'text-[#ba1a1a] dark:text-[#ffdad6]'
              }`}
            >
              {formatMoney(myRemaining, baseCurrency, privacyMode)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="wdw-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.myGoals')}
              </h2>
              <button
                type="button"
                onClick={() => setActiveView('goals')}
                className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
              >
                {t('dash.openGoals')}
              </button>
            </div>
            {myGoals.length === 0 ? (
              <p className="text-xs text-[#404944] dark:text-[#bfc9c3]">{t('dash.noGoalsYet')}</p>
            ) : (
              <div className="space-y-3">
                {myGoals.map((g) => {
                  const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                  return (
                    <div key={g.id} className="wdw-surface-tier rounded-xl p-3">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>
                          {g.icon} {entityText(g.name)}
                        </span>
                        <span className="font-numeric text-[#064E3B] dark:text-[#b0f0d6]">{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#dae2fd] dark:bg-[#24342f]">
                        <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="wdw-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.myRecentActivity')}
              </h2>
              <button
                type="button"
                onClick={() => setActiveView('transactions')}
                className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
              >
                {t('dash.fullLedger')}
              </button>
            </div>
            {recentTransactions.length === 0 ? (
              <p className="text-xs text-[#404944] dark:text-[#bfc9c3]">{t('dash.noPersonalTx')}</p>
            ) : (
              <div className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
                {recentTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-[#18201d] dark:text-white">{tx.merchant}</div>
                      <div className="font-numeric text-[#404944] dark:text-[#bfc9c3]">{tx.date}</div>
                    </div>
                    <div
                      className={`font-numeric font-semibold ${
                        tx.type === 'income' || tx.type === 'refund'
                          ? 'text-[#10B981]'
                          : 'text-[#18201d] dark:text-white'
                      }`}
                    >
                      {tx.type === 'income' || tx.type === 'refund' ? '+' : '-'}
                      {formatMoney(tx.amount, tx.currency, privacyMode)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const smartAlerts = detectFinancialAnomalies(state, selectedMonth, today, language).slice(0, 3);
  const envelopes = computeCategoryEnvelopesWithRollover(
    state.transactions,
    state.categories,
    selectedMonth,
    selectedMemberId
  );
  const totalAvailableBudget = envelopes.reduce((s, e) => s + e.availableBudget, 0);
  const pace = computeBudgetPace(selectedMonth, totalAvailableBudget, summary.expense, today);
  const lowThreshold = forecastScope === 'checking' ? 1000 : 5000;
  const forecast = computeCashflowForecast(state, {
    scope: forecastScope,
    horizonDays: 90,
    startDate: today,
    lowBalanceThreshold: lowThreshold,
    language,
  });
  const netWorthHistory = computeNetWorthHistory(state, selectedMonth, 6, language);
  const netWorth6MoDelta =
    netWorthHistory.length >= 2
      ? Number(
          (
            netWorthHistory[netWorthHistory.length - 1].netWorth - netWorthHistory[0].netWorth
          ).toFixed(2)
        )
      : 0;

  const step1Done = state.accounts.some((a) => a.initialBalance > 0);
  const step2Done = state.transactions.length > 0;
  const step3Done = state.goals.length > 0 || (state.sips ?? []).length > 0;
  const step4Done =
    state.accounts.some((a) => Boolean(a.nomineeName?.trim())) ||
    (state.policies ?? []).length > 0;
  const completedStepsCount = [step1Done, step2Done, step3Done, step4Done].filter(Boolean).length;
  const showShieldChecklist =
    !roleCapabilities.isDependent &&
    !state.settings.onboardingChecklistDismissed &&
    completedStepsCount < 4;

  const renderCategoryEntriesContent = (isDialog = false) => {
    if (!selectedCategoryRow) return null;
    const categoryLabel = catName(selectedCategoryRow.category);
    return (
      <div key={selectedCategoryRow.category.id} className="wdw-panel-reveal space-y-3">
        <div className="flex items-start justify-between gap-3 border-b border-[#18201d]/10 pb-3 dark:border-[#2a3b35]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span aria-hidden="true">{selectedCategoryRow.category.icon}</span>
              <h3 className="break-words text-sm font-bold text-[#18201d] dark:text-white">
                {t('dash.catEntriesHeading', {
                  category: categoryLabel,
                  month: formatMonth(selectedMonth),
                })}
              </h3>
            </div>
            <p className="mt-0.5 text-xs font-medium text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.catEntriesTotal', {
                count: selectedCategoryEntries.length,
                total: formatMoney(selectedCategoryRow.spent, baseCurrency, privacyMode),
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={closeCategoryDetail}
            aria-label={t('dash.catEntriesClose')}
            className={`inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-[#4a544f] hover:bg-[#18201d]/6 dark:text-[#b7c4be] dark:hover:bg-white/10 ${
              isDialog ? '' : 'px-2 text-xs font-semibold'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {selectedCategoryEntries.length === 0 ? (
          <p className="py-4 text-xs text-[#4a544f] dark:text-[#b7c4be]">
            {t('dash.catNoEntries', { month: formatMonth(selectedMonth) })}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#18201d]/10 bg-white dark:border-[#2a3b35] dark:bg-[#15211e]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#18201d]/10 bg-[#f7f4ee] text-[11px] font-semibold text-[#4a544f] dark:border-[#2a3b35] dark:bg-[#1b2925] dark:text-[#b7c4be]">
                <tr>
                  <th className="px-3 py-2">{t('dash.colMerchant')}</th>
                  <th className="px-2.5 py-2">{t('dash.colDate')}</th>
                  <th className="px-2.5 py-2 text-right">{t('dash.colAmount')}</th>
                  <th className="px-2 py-2 text-right">{t('tx.thActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18201d]/8 dark:divide-[#2a3b35]">
                {selectedCategoryEntries.map(({ tx, amount }) => {
                  const member = membersById.get(tx.memberId);
                  return (
                    <tr key={tx.id}>
                      <td className="px-3 py-2.5">
                        <div className="break-words font-semibold text-[#18201d] dark:text-white">
                          {entityText(tx.merchant)}
                        </div>
                        {member && (
                          <div className="text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                            {memName(member)}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#4a544f] dark:text-[#b7c4be]">
                        {localizeShortDay(tx.date, language)}
                      </td>
                      <td className="font-numeric px-2.5 py-2.5 text-right font-bold whitespace-nowrap text-[#18201d] dark:text-white">
                        {formatMoney(amount, baseCurrency, privacyMode)}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          {tx.receiptId && (
                            <button
                              type="button"
                              onClick={() => openReceiptPreview(tx.id)}
                              aria-label={`${t('dash.viewReceiptAction')}: ${entityText(tx.merchant)}`}
                              title={t('dash.viewReceiptAction')}
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#003527] hover:bg-[#b0f0d6]/40 dark:text-[#b0f0d6] dark:hover:bg-[#064E3B]/40"
                            >
                              <FileImage className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openQuickAdd(tx)}
                            aria-label={`${t('dash.editTxAction')}: ${entityText(tx.merchant)}`}
                            title={t('dash.editTxAction')}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#4a544f] hover:bg-[#f2ede3] hover:text-[#003527] dark:text-[#b7c4be] dark:hover:bg-[#1b2925]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() =>
              openLedgerForCategory(selectedCategoryRow.category.id, {
                view: 'dashboard',
                month: selectedMonth,
                memberId: selectedMemberId,
                categoryId: selectedCategoryRow.category.id,
                scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
              })
            }
            className="wdw-btn-quiet inline-flex min-h-[36px] items-center px-2.5 text-xs font-bold"
          >
            {t('dash.openInLedger')}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      <StarterTemplatesModal
        open={templatesModalOpen}
        onClose={() => setTemplatesModalOpen(false)}
      />

      {/* Mobile Modal Sheet for Category Entry Disclosure (focus trapped & restored cleanly) */}
      {!isDesktop && selectedCategoryRow && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#18201d]/50 p-3 backdrop-blur-xs sm:items-center"
          onClick={closeCategoryDetail}
        >
          <div
            ref={mobileCategoryDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('dash.catEntriesHeading', {
              category: catName(selectedCategoryRow.category),
              month: formatMonth(selectedMonth),
            })}
            onClick={(e) => e.stopPropagation()}
            className="wdw-ledger-sheet max-h-[85vh] w-full max-w-lg overflow-y-auto p-4 sm:p-6"
          >
            {renderCategoryEntriesContent(true)}
          </div>
        </div>
      )}

      {/* Contextual Sample / Household Ribbon */}
      {authSession?.isDemo && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#d7cfc2] bg-[#fdfbf7] px-3.5 py-2.5 dark:border-[#2a3b35] dark:bg-[#121c19]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-editorial text-sm font-bold text-[#003527] dark:text-[#b0f0d6]">
              {entityText(state.settings.householdName)}
            </span>
            <span className="rounded-full border border-[#d97706]/30 bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#78350F] dark:border-[#f59e0b]/40 dark:bg-[#904d00]/40 dark:text-[#fde68a]">
              {t('layout.sampleBadge')}
            </span>
            <span className="text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.selectedMonthLabel')}:{' '}
              <strong className="font-semibold text-[#18201d] dark:text-white">{formatMonth(selectedMonth)}</strong>
            </span>
            <span className="text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.viewingScope')}:{' '}
              <strong className="font-semibold text-[#18201d] dark:text-white">
                {selectedMemberId === 'all'
                  ? t('dash.entireFamily')
                  : memName(state.members.find((m) => m.id === selectedMemberId))}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {authSession.isSampleHousehold && (
              <button
                type="button"
                onClick={resetSampleDemo}
                className="wdw-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{language === 'gu' ? 'નમૂનો રીસેટ કરો' : 'Reset sample'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={leaveSampleToSignup}
              className="wdw-btn-secondary inline-flex min-h-[36px] items-center px-3 text-xs font-semibold"
            >
              {t('layout.createOwnHousehold')}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="wdw-btn-quiet inline-flex min-h-[36px] items-center gap-1.5 px-2.5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('layout.exitSample')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Persistent Save Confirmation & Older-Month Jump Strip */}
      {lastSaveNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10B981]/35 bg-[#b0f0d6]/30 px-4 py-3 text-xs font-semibold text-[#003527] dark:border-[#0F766E] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
            <span>
              {lastSaveNotice.isEdit
                ? t('save.updatedLine', {
                    merchant: entityText(lastSaveNotice.merchant),
                    amount: formatMoney(lastSaveNotice.amount, lastSaveNotice.currency, privacyMode),
                    status:
                      lastSaveNotice.persistence === 'synced'
                        ? t('save.synced')
                        : t('save.onDevice'),
                  })
                : t('save.recordedLine', {
                    merchant: entityText(lastSaveNotice.merchant),
                    amount: formatMoney(lastSaveNotice.amount, lastSaveNotice.currency, privacyMode),
                    status:
                      lastSaveNotice.persistence === 'synced'
                        ? t('save.synced')
                        : t('save.onDevice'),
                  })}
            </span>
            {lastSaveNotice.monthKey !== selectedMonth && (
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-[#78350F] dark:bg-[#121c19] dark:text-[#fde68a]">
                {t('save.addedToOtherMonth', { month: formatMonth(lastSaveNotice.monthKey) })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {lastSaveNotice.monthKey !== selectedMonth && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(lastSaveNotice.monthKey);
                  dismissLastSaveNotice();
                }}
                className="wdw-btn-primary inline-flex min-h-[34px] items-center px-3 text-xs font-bold"
              >
                {t('save.openMonth', { month: formatMonth(lastSaveNotice.monthKey) })}
              </button>
            )}
            <button
              type="button"
              onClick={dismissLastSaveNotice}
              aria-label={t('a11y.dismissToast')}
              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header row with one unmistakable Add transaction action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[34px] sm:leading-[40px] dark:text-[#f2f5f3]">
            {t('dash.title')}
          </h1>
          <p className="mt-0.5 text-sm text-[#4a544f] dark:text-[#b7c4be]">
            {formatMonth(selectedMonth)} •{' '}
            {selectedMemberId === 'all'
              ? t('dash.entireFamily')
              : memName(state.members.find((m) => m.id === selectedMemberId))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.transactions.length === 0 && roleCapabilities.canDeleteHouseholdData && (
            <button
              type="button"
              onClick={() => setTemplatesModalOpen(true)}
              className="wdw-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t('onb.useStarterBannerBtn')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className="wdw-btn-secondary inline-flex min-h-[40px] items-center px-3.5 py-2 text-xs font-semibold"
          >
            {t('dash.monthlyStatement')}
          </button>
          <button
            type="button"
            onClick={() => openQuickAdd(null)}
            className="wdw-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-bold shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>{t('layout.addTransaction')}</span>
          </button>
        </div>
      </div>

      {/* Empty Household Welcome Ledger */}
      {state.transactions.length === 0 && (
        <section className="wdw-ledger-sheet p-6 text-center sm:p-8">
          <div className="mx-auto max-w-md space-y-3">
            <svg
              viewBox="0 0 120 72"
              width="120"
              height="72"
              aria-hidden="true"
              className="mx-auto text-[#003527] dark:text-[#80bea6]"
            >
              <rect x="10" y="10" width="100" height="54" rx="8" fill="#fdfbf7" stroke="currentColor" strokeWidth="2" />
              <line x1="60" y1="10" x2="60" y2="64" stroke="#d7cfc2" strokeWidth="1.5" />
              <line x1="20" y1="26" x2="50" y2="26" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <line x1="20" y1="36" x2="48" y2="36" stroke="#c7bfb0" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="20" y1="46" x2="44" y2="46" stroke="#c7bfb0" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="68" y="22" width="32" height="12" rx="4" fill="#fef3c7" stroke="#d97706" strokeWidth="1.4" />
              <line x1="68" y1="44" x2="98" y2="44" stroke="#c7bfb0" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <h2 className="text-lg font-bold text-[#003527] dark:text-[#b0f0d6]">
              {t('dash.welcomeEmptyTitle')}
            </h2>
            <p className="text-xs leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.welcomeEmptyDesc')} ({entityText(state.settings.householdName)} · {baseCurrency})
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openQuickAdd(null)}
                className="wdw-btn-primary inline-flex min-h-[44px] items-center gap-1.5 px-5 py-2.5 text-sm font-bold shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>{t('dash.addFirstTx')}</span>
              </button>
              {roleCapabilities.canManageSettings && (
                <button
                  type="button"
                  onClick={() => setActiveView('settings')}
                  className="wdw-btn-secondary inline-flex min-h-[44px] items-center px-4 py-2 text-xs font-semibold"
                >
                  {t('nav.settings')}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 4-Step Family Financial Shield Onboarding Checklist */}
      {showShieldChecklist && (!authSession || !authSession.isDemo || state.transactions.length === 0) && (
        <div className="wdw-card-elevated rounded-2xl border border-[#064E3B]/15 bg-gradient-to-r from-[#b0f0d6]/25 via-white to-[#FEF3C7]/45 p-5 dark:border-[#80bea6]/20 dark:from-[#064E3B]/30 dark:via-[#121c19] dark:to-[#904d00]/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
              <span className="text-xs font-bold text-[#18201d] dark:text-white">
                {t('onb.shieldTitle')}
              </span>
              <span className="font-numeric rounded-full bg-[#064E3B]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]">
                {t('onb.shieldProgress', { done: completedStepsCount })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ onboardingChecklistDismissed: true })}
              className="text-[11px] font-semibold text-[#404944] hover:text-[#18201d] dark:text-[#bfc9c3]"
            >
              {t('onb.dismiss')}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                done: step1Done,
                label: t('onb.step1'),
                onClick: () => setActiveView('accounts'),
              },
              {
                done: step2Done,
                label: t('onb.step2'),
                onClick: () => openQuickAdd(null),
              },
              {
                done: step3Done,
                label: t('onb.step3'),
                onClick: () => setActiveView('goals'),
              },
              {
                done: step4Done,
                label: t('onb.step4'),
                onClick: () =>
                  setActiveView(roleCapabilities.allowedViews.includes('safety') ? 'safety' : 'accounts'),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition ${
                  item.done
                    ? 'border-[#10B981]/30 bg-[#b0f0d6]/30 text-[#064E3B] dark:border-[#0F766E] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]'
                    : 'border-[#bfc9c3]/50 bg-white text-[#18201d] hover:border-[#0F766E] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#f2f5f3]'
                }`}
              >
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    item.done ? 'text-[#10B981]' : 'text-[#bfc9c3] dark:text-[#707974]'
                  }`}
                />
                <span className={item.done ? 'line-through opacity-75' : ''}>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {smartAlerts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 dark:border-[#904d00] dark:bg-[#904d00]/25">
          <div className="flex items-center gap-2.5 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>
              <strong className="text-[#2f1500] dark:text-[#ffdcc3]">
                {smartAlerts[0].title}:
              </strong>{' '}
              <span className="text-[#663500] dark:text-[#ffdcc3]/90">
                {smartAlerts[0].detail}
              </span>
              {smartAlerts.length > 1 && (
                <span className="ml-1.5 font-semibold text-[#904d00] dark:text-[#ffb77d]">
                  {t('dash.moreAlerts', { count: smartAlerts.length - 1 })}
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('automation')}
            className="text-xs font-semibold text-[#064E3B] hover:underline dark:text-[#b0f0d6]"
          >
            {t('dash.reviewAlerts')}
          </button>
        </div>
      )}

      {/* Unified Account-Book Monthly Statement: Money In, Money Out, Remaining Balance */}
      <section
        aria-label={t('dash.monthlyStatement')}
        className="wdw-ledger-sheet wdw-ledger-ruled grid grid-cols-1 divide-y divide-[#18201d]/10 overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-[#2a3b35]"
      >
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3.5 sm:block sm:p-6 dark:bg-[#15211e]">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#003527]/8 text-[#003527] dark:bg-[#064e3b]/50 dark:text-[#b0f0d6]">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
              <span className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
                {t('dash.monthlyIncome')}
              </span>
            </div>
            <div className="font-numeric mt-1 text-xs font-medium text-[#0F766E] sm:hidden dark:text-[#6ac0b6]">
              {t('dash.vsPriorMonth', {
                delta: incomeDelta >= 0 ? `+${incomeDelta}%` : `${incomeDelta}%`,
              })}
            </div>
          </div>
          <div className="text-right">
            <div className="font-numeric text-xl font-bold whitespace-nowrap text-[#18201d] sm:mt-3 sm:text-[28px] dark:text-white">
              {formatMoney(summary.income, baseCurrency, privacyMode)}
            </div>
            <div className="font-numeric mt-1.5 hidden text-xs font-medium text-[#0F766E] sm:block dark:text-[#6ac0b6]">
              {t('dash.vsPriorMonth', {
                delta: incomeDelta >= 0 ? `+${incomeDelta}%` : `${incomeDelta}%`,
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3.5 sm:block sm:p-6 dark:bg-[#15211e]">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#fde68a]">
                <ArrowDownRight className="h-3.5 w-3.5" />
              </span>
              <span className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
                {t('dash.monthlySpending')}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#4a544f] sm:hidden dark:text-[#b7c4be]">
              <span className="font-numeric rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#78350F] dark:bg-[#904d00]/40 dark:text-[#fde68a]">
                {t('dash.safePerDay', {
                  amt: formatMoney(pace.dailySafeToSpend, baseCurrency, privacyMode),
                })}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-numeric text-xl font-bold whitespace-nowrap text-[#18201d] sm:mt-3 sm:text-[28px] dark:text-white">
              {formatMoney(summary.expense, baseCurrency, privacyMode)}
            </div>
            <div className="mt-1.5 hidden flex-wrap items-center justify-end gap-2 text-xs text-[#4a544f] sm:flex dark:text-[#b7c4be]">
              <span className="font-numeric">
                {t('dash.vsPriorShort', {
                  delta: expenseDelta >= 0 ? `+${expenseDelta}%` : `${expenseDelta}%`,
                })}
              </span>
              <span className="font-numeric rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#78350F] dark:bg-[#904d00]/40 dark:text-[#fde68a]">
                {t('dash.safePerDay', {
                  amt: formatMoney(pace.dailySafeToSpend, baseCurrency, privacyMode),
                })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 bg-[#003527]/[0.04] px-4 py-3.5 sm:block sm:p-6 dark:bg-[#064e3b]/30">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#003527]/12 text-[#003527] dark:bg-[#064e3b]/60 dark:text-[#b0f0d6]">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="label-caps text-[#003527] dark:text-[#b0f0d6]">
                {t('dash.netCashflow')}
              </span>
            </div>
            <div className="mt-1 text-xs text-[#4a544f] sm:hidden dark:text-[#b7c4be]">
              {t('dash.savingsRate')}{' '}
              <span className="font-numeric font-semibold text-[#003527] dark:text-[#b0f0d6]">
                {summary.savingsRate}%
              </span>
            </div>
          </div>
          <div className="text-right">
            <div
              className={`font-numeric text-xl font-bold whitespace-nowrap sm:mt-3 sm:text-[28px] ${
                summary.netSavings >= 0
                  ? 'text-[#003527] dark:text-[#b0f0d6]'
                  : 'text-[#b42318] dark:text-[#fda29b]'
              }`}
            >
              {summary.netSavings >= 0 && !privacyMode ? '+' : ''}
              {formatMoney(summary.netSavings, baseCurrency, privacyMode)}
            </div>
            <div className="mt-1.5 hidden text-xs text-[#4a544f] sm:block dark:text-[#b7c4be]">
              {t('dash.savingsRate')}{' '}
              <span className="font-numeric font-semibold text-[#003527] dark:text-[#b0f0d6]">
                {summary.savingsRate}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Where It Went: Category Breakdown + Inline Detail Panel on Desktop */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="wdw-card p-5 sm:p-6 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#18201d] dark:text-white">
                {t('dash.spendingByCategory')}
              </h2>
              <p className="mt-0.5 text-xs text-[#4a544f] dark:text-[#b7c4be]">
                {t('dash.catSelectHint')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('budgets')}
              className="wdw-btn-quiet px-2 py-1 text-xs font-semibold"
            >
              {t('dash.manageBudgets')}
            </button>
          </div>
          <CategoryDonutChart
            slices={catSpending.map((c) => ({
              id: c.category.id,
              label: catName(c.category),
              value: c.spent,
              color: c.category.color,
              icon: c.category.icon,
            }))}
            currency={baseCurrency}
            privacyMode={privacyMode}
            selectedId={selectedCategoryId}
            onSelectSlice={(id) =>
              setSelectedCategoryId((prev) => (prev === id ? null : id))
            }
          />
        </div>

        {/* Desktop Inline Detail Disclosure beside Spending Breakdown */}
        {isDesktop && (
          <div
            className={`wdw-ledger-sheet p-5 sm:p-6 lg:col-span-5 ${
              selectedCategoryRow ? 'border-l-[3px] border-l-[#d97706]' : ''
            }`}
          >
            {selectedCategoryRow ? (
              renderCategoryEntriesContent(false)
            ) : (
              <div className="space-y-4">
                <div className="border-b border-[#18201d]/10 pb-3 dark:border-[#2a3b35]">
                  <span className="label-caps text-[#003527] dark:text-[#b0f0d6]">
                    {formatMonth(selectedMonth)}
                  </span>
                  <h3 className="font-editorial mt-1 text-base font-semibold text-[#18201d] dark:text-white">
                    {language === 'gu' ? 'શ્રેણીની પાવતી અને વિગતો' : 'Category Receipts & Details'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4a544f] dark:text-[#b7c4be]">
                    {t('dash.catSelectHint')}
                  </p>
                </div>
                {topQuickCategories.length > 0 && (
                  <div className="space-y-2">
                    {topQuickCategories.map((item) => (
                      <button
                        key={item.category.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(item.category.id)}
                        className="wdw-btn-secondary flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold"
                      >
                        <span className="break-words">
                          {item.category.icon} {catName(item.category)}
                        </span>
                        <span className="font-numeric shrink-0 text-right font-bold text-[#003527] dark:text-[#b0f0d6]">
                          {formatMoney(item.spent, baseCurrency, privacyMode)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Separate Planning, Net Worth & Family Projections Section */}
      <div className="space-y-6 border-t border-[#18201d]/10 pt-6 dark:border-[#2a3b35]">
        <h2 className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
          {t('dash.planningToolsHeading')}
        </h2>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Visually distinct Shared Household Net Worth Card */}
          <div className="wdw-hero-vault flex flex-col justify-between p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <span className="label-caps inline-flex items-center gap-1.5 text-[#A7F3D0]">
                <Wallet className="h-3.5 w-3.5" />
                {t('dash.familyNetWorth')}
              </span>
              <div className="flex items-center gap-2">
                <HouseholdAvatarStack members={state.members} max={3} />
                <button
                  type="button"
                  onClick={() => updateSettings({ privacyMode: !privacyMode })}
                  aria-label={
                    language === 'gu'
                      ? privacyMode
                        ? 'કુલ સંપત્તિની રકમ બતાવો'
                        : 'કુલ સંપત્તિની રકમ છુપાવો'
                      : privacyMode
                      ? 'Show net worth amounts'
                      : 'Mask net worth amounts'
                  }
                  title={t('layout.privacyTitle')}
                  className="rounded-lg bg-white/10 p-1.5 text-[#A7F3D0] transition hover:bg-white/20 hover:text-white"
                >
                  {privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
            <div className="font-numeric mt-3 text-right text-3xl font-bold text-white">
              {formatMoney(netWorth.netWorth, baseCurrency, privacyMode)}
            </div>
            <p className="mt-1.5 text-xs text-[#d1fae5]">{t('dash.netWorthSub')}</p>
            <div className="font-numeric mt-3 border-t border-white/15 pt-2.5 text-xs text-[#A7F3D0]">
              {t('dash.assetsShort', {
                amt: formatMoney(netWorth.assets, baseCurrency, privacyMode, true),
              })}{' '}
              • {t('dash.sixMonthTag')}{' '}
              <span className="font-semibold text-white">
                {netWorth6MoDelta >= 0 && !privacyMode ? '+' : ''}
                {formatMoney(netWorth6MoDelta, baseCurrency, privacyMode, true)}
              </span>
            </div>
          </div>

          <div className="wdw-card p-6 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.trendTitle')}
              </h2>
              <span className="text-xs text-[#404944] dark:text-[#bfc9c3]">
                {t('dash.incomeVsSpend')}
              </span>
            </div>
            <CashflowChart data={trendData} currency={baseCurrency} privacyMode={privacyMode} />
          </div>
        </div>
      </div>

      {/* 90-Day Liquid Cashflow Forecast */}
      <div className="wdw-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.forecastTitle')}
              </h2>
            </div>
            <p className="text-xs text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.forecastDesc')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-[#f2ede3] p-1 text-xs dark:bg-[#15211e]">
              <button
                type="button"
                onClick={() => setForecastScope('checking')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  forecastScope === 'checking'
                    ? 'bg-white text-[#064E3B] shadow-2xs dark:bg-[#24342f] dark:text-white'
                    : 'text-[#404944] dark:text-[#bfc9c3]'
                }`}
              >
                {t('dash.checkingCash')}
              </button>
              <button
                type="button"
                onClick={() => setForecastScope('liquid')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  forecastScope === 'liquid'
                    ? 'bg-white text-[#064E3B] shadow-2xs dark:bg-[#24342f] dark:text-white'
                    : 'text-[#404944] dark:text-[#bfc9c3]'
                }`}
              >
                {t('dash.allLiquid')}
              </button>
            </div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="wdw-surface-tier rounded-xl p-3">
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('dash.currentBalance')}</div>
            <div className="font-numeric text-sm font-bold text-[#18201d] dark:text-white">
              {formatMoney(forecast.startingBalance, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="wdw-surface-tier rounded-xl p-3">
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('dash.in90Days')}</div>
            <div className="font-numeric text-sm font-bold text-[#0F766E] dark:text-[#6ac0b6]">
              {formatMoney(forecast.endingBalance, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="wdw-surface-tier rounded-xl p-3">
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('dash.netDelta90')}</div>
            <div
              className={`font-numeric text-sm font-bold ${
                forecast.netProjectedChange >= 0
                  ? 'text-[#10B981]'
                  : 'text-[#ba1a1a]'
              }`}
            >
              {forecast.netProjectedChange >= 0 ? '+' : ''}
              {formatMoney(forecast.netProjectedChange, baseCurrency, privacyMode)}
            </div>
          </div>
          <div className="wdw-surface-tier rounded-xl p-3">
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.lowestPoint', { date: forecast.lowestDate.slice(5) })}
            </div>
            <div
              className={`font-numeric text-sm font-bold ${
                forecast.lowestBalance < lowThreshold
                  ? 'text-[#D97706]'
                  : 'text-[#18201d] dark:text-white'
              }`}
            >
              {formatMoney(forecast.lowestBalance, baseCurrency, privacyMode)}
            </div>
          </div>
        </div>

        {forecast.lowBalanceAlerts.length > 0 && (
          <div className="mb-3 rounded-lg border border-[#FCD34D] bg-[#FEF3C7] px-3 py-2 text-xs font-semibold text-[#904d00] dark:border-[#904d00] dark:bg-[#904d00]/30 dark:text-[#ffdcc3]">
            {t('dash.lowBalAlert', {
              threshold: formatMoney(lowThreshold, baseCurrency, privacyMode),
              date: forecast.lowBalanceAlerts[0].date,
              balance: formatMoney(forecast.lowBalanceAlerts[0].balance, baseCurrency, privacyMode),
            })}
          </div>
        )}

        <CashflowForecastChart
          points={forecast.points}
          currency={baseCurrency}
          privacyMode={privacyMode}
          lowThreshold={lowThreshold}
        />
      </div>

      {/* Financial Health Score + 50/30/20 + Member Pulse */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Financial Health */}
        <div className="wdw-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#064E3B] dark:text-[#b0f0d6]" />
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.healthTitle')}
              </h2>
            </div>
            <span className="font-numeric rounded-full bg-[#b0f0d6]/60 px-2.5 py-1 text-xs font-bold text-[#002117] dark:bg-[#064E3B] dark:text-[#b0f0d6]">
              {t('dash.scoreGrade', { score: health.score, grade: health.grade })}
            </span>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            <div className="wdw-surface-tier rounded-xl p-2.5">
              <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                {t('dash.healthSavingsRate')}
              </div>
              <div className="font-numeric text-sm font-bold text-[#064E3B] dark:text-[#b0f0d6]">
                {health.savingsRate}%
              </div>
            </div>
            <div className="wdw-surface-tier rounded-xl p-2.5">
              <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                {t('dash.healthRunway')}
              </div>
              <div className="font-numeric text-sm font-bold text-[#18201d] dark:text-white">
                {t('dash.healthMonthsVal', { m: health.emergencyMonths })}
              </div>
            </div>
            <div className="wdw-surface-tier rounded-xl p-2.5">
              <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                {t('dash.healthOnBudget')}
              </div>
              <div className="font-numeric text-sm font-bold text-[#0F766E] dark:text-[#6ac0b6]">
                {health.budgetAdherencePct}%
              </div>
            </div>
          </div>

          <ul className="space-y-2">
            {health.insights.map((tip, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-[#404944] dark:text-[#bfc9c3]"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 50/30/20 Breakdown */}
        <div className="wdw-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
              {t('dash.ruleTitle')}
            </h2>
            <span className="font-numeric text-xs text-[#404944] dark:text-[#bfc9c3]">
              {t('dash.targetRatio')}
            </span>
          </div>

          <div className="space-y-4">
            {[
              {
                label: t('dash.needsTarget'),
                pct: rule503020.needsPct,
                target: 50,
                amount: rule503020.needs,
                bar: 'bg-[#064E3B] dark:bg-[#0F766E]',
              },
              {
                label: t('dash.wantsTarget'),
                pct: rule503020.wantsPct,
                target: 30,
                amount: rule503020.wants,
                bar: 'bg-[#D97706]',
              },
              {
                label: t('dash.savingsTarget'),
                pct: rule503020.savingsPct,
                target: 20,
                amount: rule503020.savings,
                bar: 'bg-[#10B981]',
              },
            ].map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#18201d] dark:text-[#f2f5f3]">
                    {row.label}
                  </span>
                  <span className="font-numeric font-bold text-[#18201d] dark:text-white">
                    {row.pct}% ({formatMoney(row.amount, baseCurrency, privacyMode, true)})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e8e1d5] dark:bg-[#1b2925]">
                  <div
                    className={`h-full rounded-full ${row.bar}`}
                    style={{ width: `${Math.min(100, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Family Member Activity */}
        <div className="wdw-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
              {t('dash.familyContrib')}
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('family')}
              className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
            >
              {t('dash.detailsArrow')}
            </button>
          </div>
          <div className="space-y-3">
            {memberSummaries.map((ms) => (
              <div
                key={ms.member.id}
                className="wdw-surface-tier flex items-center justify-between rounded-xl px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <MemberRoleAvatar
                    avatar={ms.member.avatar}
                    role={ms.member.role}
                    name={memName(ms.member)}
                    size="sm"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#18201d] dark:text-white">
                      {memName(ms.member)}
                    </div>
                    <div className="font-numeric text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                      {t('dash.allowanceUsedPct', { pct: ms.allowanceUsedPct })}
                    </div>
                  </div>
                </div>
                <div className="font-numeric text-right text-xs">
                  <div className="font-semibold text-[#10B981]">
                    +{formatMoney(ms.income, baseCurrency, privacyMode, true)}
                  </div>
                  <div className="font-semibold text-[#904d00] dark:text-[#ffb77d]">
                    -{formatMoney(ms.expense, baseCurrency, privacyMode, true)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Portfolio & 10-Year Projection Pulse */}
      <div className="wdw-card border border-[#064E3B]/15 bg-gradient-to-r from-[#b0f0d6]/20 via-white to-[#FEF3C7]/35 p-6 dark:border-[#80bea6]/20 dark:from-[#064E3B]/30 dark:via-[#121c19] dark:to-[#004d47]/25">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
            <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
              {t('dash.portfolioPulseTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('accounts')}
            className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
          >
            {t('dash.openPortfolio')}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('inv.portfolioValue')}</div>
            <div className="font-numeric text-lg font-bold text-[#18201d] dark:text-white">
              {formatMoney(portfolio.totalCurrentValue, baseCurrency, privacyMode)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('inv.unrealizedGain')}</div>
            <div
              className={`font-numeric text-lg font-bold ${
                portfolio.totalGain >= 0
                  ? 'text-[#10B981]'
                  : 'text-[#ba1a1a]'
              }`}
            >
              {portfolio.totalGain >= 0 ? '+' : ''}
              {formatMoney(portfolio.totalGain, baseCurrency, privacyMode)} ({portfolio.totalGainPct}
              %)
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('inv.monthlySip')}</div>
            <div className="font-numeric text-lg font-bold text-[#0F766E] dark:text-[#6ac0b6]">
              {formatMoney(portfolio.activeMonthlySip, baseCurrency, privacyMode)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('dash.proj10YrShort')}</div>
            <div className="font-numeric text-lg font-bold text-[#064E3B] dark:text-[#b0f0d6]">
              {formatMoney(proj10Yr.finalValue, baseCurrency, privacyMode)}
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Bills & Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="wdw-card p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#D97706]" />
              <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
                {t('dash.upcomingBills')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('bills')}
              className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
            >
              {t('dash.viewAll')}
            </button>
          </div>

          <div className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
            {upcomingBills.map((bill) => {
              const isOverdue = bill.nextDueDate < today;
              return (
                <div
                  key={bill.id}
                  className="flex items-center justify-between py-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#18201d] dark:text-white">
                      {isOverdue && <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />}
                      <span>{entityText(bill.title)}</span>
                    </div>
                    <div className="font-numeric text-xs text-[#404944] dark:text-[#bfc9c3]">
                      {t('dash.dueLine', {
                        date: bill.nextDueDate,
                        freq: freqLabel(bill.frequency),
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-numeric text-sm font-semibold ${
                        bill.type === 'income'
                          ? 'text-[#10B981]'
                          : 'text-[#18201d] dark:text-white'
                      }`}
                    >
                      {bill.type === 'income' ? '+' : ''}
                      {formatMoney(bill.amount, bill.currency, privacyMode)}
                    </span>
                    <button
                      type="button"
                      onClick={() => postRecurringDue(bill.id)}
                      className="wdw-btn-secondary px-2.5 py-1 text-xs font-semibold"
                    >
                      {t('dash.post')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="wdw-card p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#18201d] dark:text-white">
              {t('dash.recentActivity', { month: formatMonth(selectedMonth) })}
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('transactions')}
              className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
            >
              {t('dash.fullLedger')}
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#404944] dark:text-[#bfc9c3]">{t('dash.noTxMonth')}</p>
          ) : (
            <div className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
              {recentTransactions.map((tx) => {
                const cat = state.categories.find((c) => c.id === tx.categoryId);
                const member = state.members.find((m) => m.id === tx.memberId);
                const account = state.accounts.find((a) => a.id === tx.accountId);
                return (
                  <div
                    key={tx.id}
                    onClick={() => openQuickAdd(tx)}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-1 py-3 transition hover:bg-[#f2ede3]/70 dark:hover:bg-[#1b2925]/50"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-base ${
                          tx.type === 'income' || tx.type === 'refund'
                            ? 'bg-[#064E3B]/10 dark:bg-[#064E3B]/40'
                            : 'bg-[#FEF3C7] dark:bg-[#904d00]/35'
                        }`}
                      >
                        {cat?.icon ?? '💳'}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#18201d] dark:text-white">
                          {entityText(tx.merchant)}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#404944] dark:text-[#bfc9c3]">
                          <span className="font-numeric">{tx.date}</span>
                          <span>•</span>
                          <span className="rounded-full bg-[#064E3B]/8 px-2 py-0.5 text-[11px] font-medium text-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]">
                            {cat ? catName(cat) : t('tx.transfer')}
                          </span>
                          <span>•</span>
                          <span>{accName(account)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="ml-3 flex shrink-0 flex-col items-end gap-0.5">
                      <div
                        className={`font-numeric whitespace-nowrap text-sm font-semibold ${
                          tx.type === 'income' || tx.type === 'refund'
                            ? 'text-[#10B981]'
                            : tx.type === 'transfer'
                            ? 'text-[#0F766E] dark:text-[#6ac0b6]'
                            : 'text-[#18201d] dark:text-white'
                        }`}
                      >
                        {tx.type === 'income' || tx.type === 'refund'
                          ? '+'
                          : tx.type === 'expense'
                          ? '-'
                          : '⇄ '}
                        {formatMoney(tx.amount, tx.currency, state.settings.privacyMode)}
                      </div>
                      {member && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#404944] dark:text-[#bfc9c3]">
                          <MemberRoleAvatar
                            avatar={member.avatar}
                            role={member.role}
                            name={memName(member)}
                            size="xs"
                          />
                          <span>{memName(member)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
