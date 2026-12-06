import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Printer,
  Receipt,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  computeCategorySpending,
  computeMonthlySummary,
  shiftMonth,
  todayISO,
} from '../utils/calculations';
import { computeCategoryEnvelopesWithRollover } from '../utils/forecast';
import { formatMoney } from '../utils/currency';
import { buildWhatsAppShareUrl, formatMonthlyFamilyDigest } from '../utils/familyDigest';
import { useI18n } from '../i18n/useI18n';

export const MonthlyReviewView: React.FC = () => {
  const {
    state,
    roleCapabilities,
    selectedMonth,
    selectedMemberId,
    setActiveView,
    openLedgerForCategory,
    postRecurringDue,
    pushToast,
  } = useFinance();
  const { language, t, formatMonth, catName, memName, entityText, freqLabel } = useI18n();
  const isGu = language === 'gu';
  const { baseCurrency, privacyMode } = state.settings;

  const summary = useMemo(
    () => computeMonthlySummary(state.transactions, selectedMonth, selectedMemberId),
    [state.transactions, selectedMonth, selectedMemberId]
  );
  const prevMonth = shiftMonth(selectedMonth, -1);
  const prevSummary = useMemo(
    () => computeMonthlySummary(state.transactions, prevMonth, selectedMemberId),
    [state.transactions, prevMonth, selectedMemberId]
  );

  const envelopes = useMemo(
    () =>
      computeCategoryEnvelopesWithRollover(
        state.transactions,
        state.categories,
        selectedMonth,
        selectedMemberId
      ),
    [state.transactions, state.categories, selectedMonth, selectedMemberId]
  );

  const spending = useMemo(
    () =>
      computeCategorySpending(
        state.transactions,
        state.categories,
        selectedMonth,
        'expense',
        selectedMemberId
      ).filter((c) => c.spent > 0),
    [state.transactions, state.categories, selectedMonth, selectedMemberId]
  );

  const monthTx = useMemo(
    () =>
      state.transactions.filter(
        (tx) =>
          tx.date.startsWith(selectedMonth) &&
          (selectedMemberId === 'all' || tx.memberId === selectedMemberId)
      ),
    [state.transactions, selectedMonth, selectedMemberId]
  );

  const pendingCount = useMemo(
    () => monthTx.filter((tx) => tx.status === 'pending').length,
    [monthTx]
  );
  const missingReceiptExpenses = useMemo(
    () => monthTx.filter((tx) => tx.type === 'expense' && tx.baseAmount >= 1000 && !tx.receiptId),
    [monthTx]
  );

  const today = todayISO();
  const upcomingBills = useMemo(() => {
    const horizon = new Date();
    horizon.setDate(horizon.getDate() + 14);
    const horizonIso = horizon.toISOString().slice(0, 10);
    return state.recurring
      .filter((r) => r.isActive && r.nextDueDate <= horizonIso)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
      .slice(0, 4);
  }, [state.recurring]);

  const budgetOutliers = useMemo(
    () =>
      envelopes
        .filter((e) => e.availableBudget > 0 && e.percentage >= 85)
        .sort((a, b) => b.percentage - a.percentage),
    [envelopes]
  );

  const spendDelta = summary.expense - prevSummary.expense;
  const savingsDelta = summary.netSavings - prevSummary.netSavings;
  const envelopeByCatId = useMemo(
    () => new Map(envelopes.map((e) => [e.category.id, e])),
    [envelopes]
  );

  const openCategoryInLedger = (categoryId: string) => {
    openLedgerForCategory(categoryId, {
      view: 'review',
      month: selectedMonth,
      memberId: selectedMemberId,
      categoryId,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  };

  const buildDigestText = () =>
    formatMonthlyFamilyDigest({
      householdName: entityText(state.settings.householdName),
      monthLabel: formatMonth(selectedMonth),
      currency: baseCurrency,
      privacyMode,
      language,
      income: summary.income,
      expense: summary.expense,
      netSavings: summary.netSavings,
      savingsRate: summary.savingsRate,
      topCategories: spending.slice(0, 3).map((c) => ({
        icon: c.category.icon,
        name: catName(c.category),
        spent: c.spent,
      })),
      upcomingBillsCount: upcomingBills.length,
      pendingCount,
    });

  const handleCopyDigest = async () => {
    const msg = buildDigestText();
    try {
      await navigator.clipboard?.writeText(msg);
    } catch {
      // ignore if clipboard blocked
    }
    pushToast(
      isGu
        ? 'માસિક પરિવાર સારાંશ કૉપિ થયો — WhatsApp અથવા SMS માં પેસ્ટ કરો.'
        : 'Monthly family summary copied — paste into WhatsApp or family chat.'
    );
  };

  const handleShareWhatsApp = () => {
    const url = buildWhatsAppShareUrl(buildDigestText());
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003527] dark:text-[#8fd3bb]">
            <CalendarCheck2 className="h-4 w-4 text-[#d97706]" />
            <span>{isGu ? 'માસિક હિસાબ તપાસ' : 'Monthly household check-in'}</span>
          </div>
          <h1 className="font-editorial mt-1 text-2xl font-semibold tracking-tight text-[#003527] sm:text-[34px] sm:leading-[40px] dark:text-[#f2f5f3]">
            {isGu ? `${formatMonth(selectedMonth)} ની માસિક સમીક્ષા` : `${formatMonth(selectedMonth)} Review`}
          </h1>
          <p className="mt-0.5 text-sm text-[#4a544f] dark:text-[#b7c4be]">
            {selectedMemberId === 'all'
              ? t('dash.entireFamily')
              : memName(state.members.find((m) => m.id === selectedMemberId))}{' '}
            ·{' '}
            {isGu
              ? `પાછલા મહિના (${formatMonth(prevMonth)}) સાથે સીધી તુલના`
              : `Compared with ${formatMonth(prevMonth)}`}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyDigest()}
            className="wdw-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-semibold"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{isGu ? 'સારાંશ કૉપિ કરો' : 'Copy summary'}</span>
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="wdw-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-semibold text-[#003527] dark:text-[#b0f0d6]"
          >
            <Share2 className="h-3.5 w-3.5 text-[#059669]" />
            <span>{isGu ? 'WhatsApp શેર' : 'Share WhatsApp'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className="wdw-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 text-xs font-semibold"
          >
            <span>{t('dash.monthlyStatement')}</span>
          </button>
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.print?.()}
            className="wdw-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-4 text-xs font-bold shadow-xs"
          >
            <Printer className="h-4 w-4" />
            <span>{isGu ? 'સમીક્ષા પ્રિન્ટ કરો' : 'Print review'}</span>
          </button>
        </div>
      </div>

      {/* 1. Ruled Monthly Balance Sheet vs Prior Month */}
      <section
        aria-label={isGu ? 'માસિક સરવાળો' : 'Monthly review totals'}
        className="wdw-ledger-sheet wdw-ledger-ruled grid grid-cols-1 divide-y divide-[#18201d]/10 overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-[#2a3b35]"
      >
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-4 sm:block sm:p-6 dark:bg-[#15211e]">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#003527]/10 text-[#003527] dark:bg-[#064e3b]/50 dark:text-[#b0f0d6]">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
            <span className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.monthlyIncome')}
            </span>
          </div>
          <div className="text-right">
            <div className="font-numeric text-xl font-bold text-[#18201d] sm:mt-3 sm:text-[26px] dark:text-white">
              {formatMoney(summary.income, baseCurrency, privacyMode)}
            </div>
            <div className="font-numeric mt-1 text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {isGu ? 'પાછલો મહિનો:' : 'Prior month:'}{' '}
              {formatMoney(prevSummary.income, baseCurrency, privacyMode)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 bg-white px-4 py-4 sm:block sm:p-6 dark:bg-[#15211e]">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#fde68a]">
              <ArrowDownRight className="h-3.5 w-3.5" />
            </span>
            <span className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.monthlySpending')}
            </span>
          </div>
          <div className="text-right">
            <div className="font-numeric text-xl font-bold text-[#18201d] sm:mt-3 sm:text-[26px] dark:text-white">
              {formatMoney(summary.expense, baseCurrency, privacyMode)}
            </div>
            <div
              className={`font-numeric mt-1 text-xs font-semibold ${
                spendDelta > 0
                  ? 'text-[#904d00] dark:text-[#fde68a]'
                  : 'text-[#003527] dark:text-[#8fd3bb]'
              }`}
            >
              {spendDelta > 0 && !privacyMode ? '+' : ''}
              {formatMoney(spendDelta, baseCurrency, privacyMode)}{' '}
              {isGu ? 'પાછલા કરતાં' : 'vs prior'}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 bg-[#003527]/[0.04] px-4 py-4 sm:block sm:p-6 dark:bg-[#064e3b]/30">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#003527]/12 text-[#003527] dark:bg-[#064e3b]/60 dark:text-[#b0f0d6]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span className="label-caps text-[#003527] dark:text-[#b0f0d6]">
              {t('dash.netCashflow')}
            </span>
          </div>
          <div className="text-right">
            <div
              className={`font-numeric text-xl font-bold sm:mt-3 sm:text-[26px] ${
                summary.netSavings >= 0
                  ? 'text-[#003527] dark:text-[#b0f0d6]'
                  : 'text-[#b42318] dark:text-[#fda29b]'
              }`}
            >
              {summary.netSavings >= 0 && !privacyMode ? '+' : ''}
              {formatMoney(summary.netSavings, baseCurrency, privacyMode)}
            </div>
            <div className="font-numeric mt-1 text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {t('dash.savingsRate')} <strong>{summary.savingsRate}%</strong> (
              {savingsDelta >= 0 && !privacyMode ? '+' : ''}
              {formatMoney(savingsDelta, baseCurrency, privacyMode)})
            </div>
          </div>
        </div>
      </section>

      {/* 2. Where It Went + Budget Check (every row drills straight into filtered Ledger) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="wdw-card p-5 sm:p-6 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#18201d] dark:text-white">
                {isGu ? 'ખર્ચની શ્રેણી અને બજેટ તપાસ' : 'Category totals & budget check'}
              </h2>
              <p className="mt-0.5 text-xs text-[#4a544f] dark:text-[#b7c4be]">
                {isGu
                  ? 'કોઈ પણ શ્રેણી પર ક્લિક કરીને ખાતાવહીમાં તેની દરેક નોંધ તપાસો.'
                  : 'Select any category to inspect its underlying entries in the Ledger.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('budgets')}
              className="wdw-btn-quiet px-2 py-1 text-xs font-bold"
            >
              {t('dash.manageBudgets')}
            </button>
          </div>

          {spending.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {t('charts.noExpenses')}
            </p>
          ) : (
            <div className="divide-y divide-[#18201d]/8 overflow-hidden rounded-xl border border-[#18201d]/10 bg-white dark:divide-[#2a3b35] dark:border-[#2a3b35] dark:bg-[#15211e]">
              {spending.map((row) => {
                const env = envelopeByCatId.get(row.category.id);
                const over = Boolean(env && env.availableBudget > 0 && env.spent > env.availableBudget);
                const near = Boolean(env && !over && env.availableBudget > 0 && env.percentage >= 85);
                return (
                  <button
                    key={row.category.id}
                    type="button"
                    onClick={() => openCategoryInLedger(row.category.id)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-[#f7f4ee] dark:hover:bg-[#1b2925]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#18201d] dark:text-white">
                        <span aria-hidden="true">{row.category.icon}</span>
                        <span>{catName(row.category)}</span>
                        {over && (
                          <span className="rounded-full bg-[#fee4e2] px-2 py-0.5 text-[10px] font-bold text-[#b42318] dark:bg-[#7a271a]/40 dark:text-[#fda29b]">
                            {isGu ? 'બજેટથી વધુ' : 'Over budget'}
                          </span>
                        )}
                        {near && (
                          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#78350F] dark:bg-[#904d00]/40 dark:text-[#fde68a]">
                            {env?.percentage}%
                          </span>
                        )}
                      </div>
                      {env && env.availableBudget > 0 && (
                        <div className="font-numeric mt-0.5 text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                          {isGu ? 'બજેટ:' : 'Budget:'}{' '}
                          {formatMoney(env.availableBudget, baseCurrency, privacyMode)}
                        </div>
                      )}
                    </div>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-numeric text-right text-sm font-bold text-[#18201d] dark:text-white">
                        {formatMoney(row.spent, baseCurrency, privacyMode)}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#6c7570]" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. What Needs Attention Next */}
        <section className="space-y-4 lg:col-span-5">
          <div className="wdw-ledger-sheet p-5 sm:p-6">
            <h2 className="text-base font-bold text-[#003527] dark:text-[#f2f5f3]">
              {isGu ? 'આગળ શેના પર ધ્યાન આપવું' : 'What needs your attention next'}
            </h2>
            <p className="mt-0.5 text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {isGu
                ? 'મહિનો બંધ કરતા પહેલા બાકી હિસાબ, રસીદો અને આવનારા બિલો તપાસો.'
                : 'Clear pending items, receipts, and near-term bills before closing the month.'}
            </p>

            <div className="mt-4 space-y-2.5">
              {/* Budget outliers summary */}
              <div className="flex items-start justify-between gap-3 rounded-xl border border-[#18201d]/10 bg-white p-3.5 dark:border-[#2a3b35] dark:bg-[#15211e]">
                <div className="flex items-start gap-2.5">
                  {budgetOutliers.length > 0 ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                  )}
                  <div className="text-xs">
                    <div className="font-bold text-[#18201d] dark:text-white">
                      {budgetOutliers.length > 0
                        ? isGu
                          ? `${budgetOutliers.length} શ્રેણીઓ બજેટ મર્યાદા પાસે/ઉપર છે`
                          : `${budgetOutliers.length} categories near or over budget`
                        : isGu
                        ? 'તમામ શ્રેણીઓ બજેટ અંદર છે'
                        : 'All budgeted categories are on track'}
                    </div>
                    {budgetOutliers[0] && (
                      <div className="mt-0.5 text-[#4a544f] dark:text-[#b7c4be]">
                        {catName(budgetOutliers[0].category)} ({budgetOutliers[0].percentage}%)
                      </div>
                    )}
                  </div>
                </div>
                {budgetOutliers[0] && (
                  <button
                    type="button"
                    onClick={() => openCategoryInLedger(budgetOutliers[0].category.id)}
                    className="wdw-btn-quiet shrink-0 px-2 py-1 text-xs font-bold"
                  >
                    {isGu ? 'જુઓ' : 'Inspect'}
                  </button>
                )}
              </div>

              {/* Pending entries check */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#18201d]/10 bg-white p-3.5 dark:border-[#2a3b35] dark:bg-[#15211e]">
                <div className="flex items-center gap-2.5 text-xs">
                  <Clock className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#6ac0b6]" />
                  <div>
                    <div className="font-bold text-[#18201d] dark:text-white">
                      {isGu
                        ? `${pendingCount} પેન્ડિંગ વ્યવહારો`
                        : `${pendingCount} pending transactions`}
                    </div>
                    <div className="text-[#4a544f] dark:text-[#b7c4be]">
                      {pendingCount === 0
                        ? isGu
                          ? 'આ મહિનાની દરેક નોંધ ક્લિયર થઈ ગઈ છે.'
                          : 'Every entry this month is cleared.'
                        : isGu
                        ? 'બેંક સ્ટેટમેન્ટ સાથે મેળવવાના બાકી છે.'
                        : 'Ready to clear against your bank statement.'}
                    </div>
                  </div>
                </div>
                {pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveView('transactions')}
                    className="wdw-btn-quiet shrink-0 px-2 py-1 text-xs font-bold"
                  >
                    {isGu ? 'ખાતાવહી' : 'Ledger'}
                  </button>
                )}
              </div>

              {/* Missing receipts check */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#18201d]/10 bg-white p-3.5 dark:border-[#2a3b35] dark:bg-[#15211e]">
                <div className="flex items-center gap-2.5 text-xs">
                  <Receipt className="h-4 w-4 shrink-0 text-[#d97706]" />
                  <div>
                    <div className="font-bold text-[#18201d] dark:text-white">
                      {isGu
                        ? `${missingReceiptExpenses.length} મોટા ખર્ચની રસીદ બાકી`
                        : `${missingReceiptExpenses.length} expenses missing receipts`}
                    </div>
                    <div className="text-[#4a544f] dark:text-[#b7c4be]">
                      {isGu
                        ? '₹1,000+ ખર્ચ માટે રસીદ તિજોરીમાં સાચવો.'
                        : 'Attach bills for ₹1,000+ purchases in Receipt Vault.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('receipts')}
                  className="wdw-btn-quiet shrink-0 px-2 py-1 text-xs font-bold"
                >
                  {t('nav.receipts')}
                </button>
              </div>
            </div>
          </div>

          {/* Near-term Upcoming Bills */}
          <div className="wdw-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#d97706]" />
                <h3 className="text-sm font-bold text-[#18201d] dark:text-white">
                  {isGu ? 'આગામી 14 દિવસના બિલ' : 'Bills due in the next 14 days'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('bills')}
                className="wdw-btn-quiet px-2 py-1 text-xs font-bold"
              >
                {t('dash.viewAll')}
              </button>
            </div>
            {upcomingBills.length === 0 ? (
              <p className="text-xs text-[#4a544f] dark:text-[#b7c4be]">
                {isGu
                  ? 'આગામી 14 દિવસમાં કોઈ નિયમિત બિલ બાકી નથી.'
                  : 'No recurring bills due in the next 14 days.'}
              </p>
            ) : (
              <div className="divide-y divide-[#18201d]/8 dark:divide-[#2a3b35]">
                {upcomingBills.map((bill) => {
                  const overdue = bill.nextDueDate < today;
                  return (
                    <div key={bill.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-[#18201d] dark:text-white">
                          {overdue && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#d97706]" />}
                          <span className="truncate">{entityText(bill.title)}</span>
                        </div>
                        <div className="font-numeric text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                          {t('dash.dueLine', {
                            date: bill.nextDueDate,
                            freq: freqLabel(bill.frequency),
                          })}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-numeric font-bold text-[#18201d] dark:text-white">
                          {formatMoney(bill.amount, bill.currency, privacyMode)}
                        </span>
                        {roleCapabilities.canWriteLedger && (
                          <button
                            type="button"
                            onClick={() => postRecurringDue(bill.id)}
                            className="wdw-btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                          >
                            {t('dash.post')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
