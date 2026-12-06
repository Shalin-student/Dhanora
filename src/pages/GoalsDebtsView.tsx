import React, { useState } from 'react';
import { CreditCard, Edit3, Plus, Target, Trash2, TrendingUp } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { DebtItem, GoalCategory, SavingsGoal } from '../types/finance';
import { debtPayoffMonths, goalMonthlyContributionNeeded, todayISO } from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { compareDebtStrategies } from '../utils/wealth';
import { filterAccountsForActor, filterGoalsForActor } from '../utils/permissions';
import { canCreateGoal } from '../utils/entitlements';
import { useI18n } from '../i18n/useI18n';

export const GoalsDebtsView: React.FC = () => {
  const {
    state,
    activeProfile,
    roleCapabilities,
    setActiveView,
    pushToast,
    upsertGoal,
    contributeGoal,
    deleteGoal,
    upsertDebt,
    recordDebtPayment,
    deleteDebt,
  } = useFinance();
  const { baseCurrency, privacyMode } = state.settings;
  const { t, entityText, accName, goalCatLabel } = useI18n();
  const visibleGoals = filterGoalsForActor(state.goals, activeProfile);
  const availableAccounts = filterAccountsForActor(state.accounts, activeProfile);
  const goalLimit = canCreateGoal(state);

  // Goal creation
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDate, setGoalDate] = useState(todayISO());
  const [goalCategory, setGoalCategory] = useState<GoalCategory>('emergency');
  const [goalIcon, setGoalIcon] = useState('🎯');

  // Contribute state
  const [contribGoalId, setContribGoalId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState('250');
  const [contribAccount, setContribAccount] = useState(state.accounts[0]?.id ?? '');

  // Debt creation
  const [debtName, setDebtName] = useState('');
  const [debtLender, setDebtLender] = useState('');
  const [debtBalance, setDebtBalance] = useState('');
  const [debtApr, setDebtApr] = useState('5.5');
  const [debtMinPay, setDebtMinPay] = useState('300');

  // Debt payment
  const [payDebtId, setPayDebtId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('300');
  const [extraDebtPayment, setExtraDebtPayment] = useState(250);

  // Inline Edit states for Goals & Debts
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState<{
    name: string;
    targetAmount: string;
    targetDate: string;
    category: GoalCategory;
    icon: string;
  } | null>(null);

  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [debtDraft, setDebtDraft] = useState<{
    name: string;
    lender: string;
    currentBalance: string;
    interestRateApr: string;
    minimumPayment: string;
  } | null>(null);

  const startEditGoal = (goal: SavingsGoal) => {
    setEditingGoalId(goal.id);
    setGoalDraft({
      name: goal.name,
      targetAmount: String(goal.targetAmount),
      targetDate: goal.targetDate,
      category: goal.category,
      icon: goal.icon,
    });
  };

  const handleSaveGoalEdit = (goal: SavingsGoal) => {
    if (!goalDraft) return;
    const target = parseFloat(goalDraft.targetAmount);
    if (!goalDraft.name.trim() || Number.isNaN(target) || target <= 0) return;
    upsertGoal({
      ...goal,
      name: goalDraft.name.trim(),
      targetAmount: target,
      targetDate: goalDraft.targetDate,
      category: goalDraft.category,
      icon: goalDraft.icon || '🎯',
    });
    setEditingGoalId(null);
    setGoalDraft(null);
  };

  const startEditDebt = (debt: DebtItem) => {
    setEditingDebtId(debt.id);
    setDebtDraft({
      name: debt.name,
      lender: debt.lender,
      currentBalance: String(debt.currentBalance),
      interestRateApr: String(debt.interestRateApr),
      minimumPayment: String(debt.minimumPayment),
    });
  };

  const handleSaveDebtEdit = (debt: DebtItem) => {
    if (!debtDraft) return;
    const bal = parseFloat(debtDraft.currentBalance);
    if (!debtDraft.name.trim() || Number.isNaN(bal) || bal < 0) return;
    upsertDebt({
      ...debt,
      name: debtDraft.name.trim(),
      lender: debtDraft.lender.trim() || debt.lender,
      originalAmount: Math.max(debt.originalAmount, bal),
      currentBalance: bal,
      interestRateApr: parseFloat(debtDraft.interestRateApr) || 0,
      minimumPayment: parseFloat(debtDraft.minimumPayment) || 0,
    });
    setEditingDebtId(null);
    setDebtDraft(null);
  };

  const debtComparison = compareDebtStrategies(state.debts, extraDebtPayment);

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalLimit.allowed) {
      pushToast(t('ent.goalLimitReached', { max: goalLimit.limit ?? 3 }));
      return;
    }
    const target = parseFloat(goalTarget);
    if (!goalName.trim() || Number.isNaN(target) || target <= 0) return;
    upsertGoal({
      id: `goal-${Date.now()}`,
      name: goalName.trim(),
      targetAmount: target,
      currentAmount: 0,
      targetDate: goalDate,
      category: goalCategory,
      linkedAccountId:
        availableAccounts.find((a) => a.type === 'savings')?.id ?? availableAccounts[0]?.id,
      ownerId: roleCapabilities.isDependent
        ? activeProfile.id
        : state.members[0]?.id ?? 'm-shared',
      priority: 'high',
      color: '#10b981',
      icon: goalIcon || '🎯',
    });
    setGoalName('');
    setGoalTarget('');
  };

  const handleAddDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(debtBalance);
    if (!debtName.trim() || Number.isNaN(bal) || bal <= 0) return;
    upsertDebt({
      id: `debt-${Date.now()}`,
      name: debtName.trim(),
      lender: debtLender.trim() || 'Bank',
      originalAmount: bal,
      currentBalance: bal,
      interestRateApr: parseFloat(debtApr) || 0,
      minimumPayment: parseFloat(debtMinPay) || 100,
      dueDay: 15,
      ownerId: state.members[0]?.id ?? 'm-shared',
      accountId: state.accounts[0]?.id,
    });
    setDebtName('');
    setDebtLender('');
    setDebtBalance('');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[32px] sm:leading-[40px] dark:text-[#f2f5f3]">
          {roleCapabilities.isDependent ? t('goals.depTitle') : t('goals.adminTitle')}
        </h1>
        <p className="text-sm text-[#404944] dark:text-[#707974]">
          {roleCapabilities.isDependent ? t('goals.depSubtitle') : t('goals.adminSubtitle')}
        </p>
      </div>

      {/* Savings Goals Section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-emerald-500" />
          <h2 className="text-lg font-bold text-[#18201d] dark:text-white">
            {t('goals.sectionHeading')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleGoals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
            const neededMonthly = goalMonthlyContributionNeeded(goal);
            const isContributing = contribGoalId === goal.id;
            const isEditing = editingGoalId === goal.id && goalDraft;

            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between wdw-card p-5"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={goalDraft.name}
                        onChange={(e) =>
                          setGoalDraft((d) => (d ? { ...d, name: e.target.value } : d))
                        }
                        className="flex-1 rounded-lg border border-[#cfc7b8] px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                      />
                      <input
                        type="text"
                        value={goalDraft.icon}
                        onChange={(e) =>
                          setGoalDraft((d) => (d ? { ...d, icon: e.target.value } : d))
                        }
                        className="w-11 rounded-lg border border-[#cfc7b8] text-center text-sm dark:border-[#2a3b35] dark:bg-[#15211e]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="1"
                        value={goalDraft.targetAmount}
                        onChange={(e) =>
                          setGoalDraft((d) => (d ? { ...d, targetAmount: e.target.value } : d))
                        }
                        className="rounded-lg border border-[#cfc7b8] px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                      />
                      <input
                        type="date"
                        value={goalDraft.targetDate}
                        onChange={(e) =>
                          setGoalDraft((d) => (d ? { ...d, targetDate: e.target.value } : d))
                        }
                        className="rounded-lg border border-[#cfc7b8] px-2 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                      />
                    </div>
                    <select
                      value={goalDraft.category}
                      onChange={(e) =>
                        setGoalDraft((d) =>
                          d ? { ...d, category: e.target.value as GoalCategory } : d
                        )
                      }
                      className="w-full rounded-lg border border-[#cfc7b8] px-2 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                    >
                      {(['emergency', 'travel', 'education', 'home', 'vehicle', 'other'] as const).map(
                        (gc) => (
                          <option key={gc} value={gc}>
                            {goalCatLabel(gc)}
                          </option>
                        )
                      )}
                    </select>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(null);
                          setGoalDraft(null);
                        }}
                        className="rounded-lg border border-[#bfc9c3]/60 px-3 py-1 text-xs font-semibold text-[#404944] dark:border-[#2a3b35] dark:text-[#bfc9c3]"
                      >
                        {t('layout.cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveGoalEdit(goal)}
                        className="rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#043D2E]"
                      >
                        {t('common.save')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#b0f0d6]/35 text-xl dark:bg-emerald-950/50">
                        {goal.icon}
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#18201d] dark:text-white">
                          {entityText(goal.name)}
                        </h3>
                        <p className="text-xs text-[#404944] dark:text-[#707974]">
                          {t('goals.targetLine', {
                            date: goal.targetDate,
                            cat: goalCatLabel(goal.category),
                          })}
                        </p>
                      </div>
                    </div>
                    {roleCapabilities.canWriteLedger && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => startEditGoal(goal)}
                          className="rounded p-1 text-[#707974] hover:bg-[#e8e1d5] hover:text-[#0F766E] dark:hover:bg-[#1b2925]"
                          aria-label={t('goals.editGoalAria', { name: goal.name })}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteGoal(goal.id)}
                          className="rounded p-1 text-[#707974] hover:text-[#ba1a1a]"
                          aria-label={t('goals.deleteGoalAria', { name: goal.name })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span>{formatMoney(goal.currentAmount, baseCurrency, privacyMode)}</span>
                      <span className="text-[#404944]">
                        {t('goals.ofTarget', {
                          amt: formatMoney(goal.targetAmount, baseCurrency, privacyMode),
                          pct,
                        })}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e8e1d5] dark:bg-[#15211e]">
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 text-xs text-[#404944] dark:text-[#bfc9c3]">
                    <TrendingUp className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>
                      {t('goals.paceNeeded')}{' '}
                      <strong>
                        {t('goals.perMo', {
                          amt: formatMoney(neededMonthly, baseCurrency, privacyMode),
                        })}
                      </strong>
                    </span>
                  </div>
                </div>

                {roleCapabilities.canWriteLedger && (
                  <div className="mt-4 border-t border-[#e6dfd2] pt-3 dark:border-[#24342f]">
                    {isContributing ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="1"
                            value={contribAmount}
                            onChange={(e) => setContribAmount(e.target.value)}
                            className="w-24 rounded-lg border border-[#cfc7b8] px-2 py-1 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          />
                          <select
                            value={contribAccount}
                            onChange={(e) => setContribAccount(e.target.value)}
                            className="flex-1 rounded-lg border border-[#cfc7b8] px-2 py-1 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          >
                            {state.accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {accName(a)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setContribGoalId(null)}
                            className="text-xs text-[#404944]"
                          >
                            {t('layout.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              contributeGoal(
                                goal.id,
                                parseFloat(contribAmount) || 0,
                                contribAccount,
                                goal.ownerId
                              );
                              setContribGoalId(null);
                            }}
                            className="rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-semibold text-white"
                          >
                            {t('goals.confirm')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setContribGoalId(goal.id)}
                        className="w-full rounded-xl bg-[#b0f0d6]/35 py-2 text-xs font-bold text-[#064E3B] hover:bg-[#b0f0d6]/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                      >
                        {t('goals.contributeBtn')}
                      </button>
                    )}
                  </div>
                )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* New Goal Form */}
        {roleCapabilities.canWriteLedger && !goalLimit.allowed && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-2.5 text-xs font-semibold text-[#904d00] dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <span>{t('ent.goalLimitReached', { max: goalLimit.limit ?? 3 })}</span>
            <button
              type="button"
              onClick={() => setActiveView('pricing')}
              className="rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-bold text-white hover:bg-[#043D2E]"
            >
              {t('ent.upgradeBtn')}
            </button>
          </div>
        )}
        {roleCapabilities.canWriteLedger && (
          <form
            onSubmit={handleAddGoal}
            className="grid grid-cols-1 gap-3 wdw-card p-4 sm:grid-cols-6"
          >
          <input
            type="text"
            required
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder={t('goals.newNamePlaceholder')}
            className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs sm:col-span-2 dark:border-[#2a3b35] dark:bg-[#15211e]"
          />
          <input
            type="number"
            min="1"
            required
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder={t('goals.targetAmtPlaceholder')}
            className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
          />
          <input
            type="date"
            value={goalDate}
            onChange={(e) => setGoalDate(e.target.value)}
            className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
          />
          <div className="flex gap-2">
            <select
              value={goalCategory}
              onChange={(e) => setGoalCategory(e.target.value as GoalCategory)}
              className="w-full rounded-xl border border-[#cfc7b8] px-2 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
            >
              {(['emergency', 'travel', 'education', 'home', 'vehicle', 'other'] as const).map(
                (gc) => (
                  <option key={gc} value={gc}>
                    {goalCatLabel(gc)}
                  </option>
                )
              )}
            </select>
            <input
              type="text"
              value={goalIcon}
              onChange={(e) => setGoalIcon(e.target.value)}
              className="w-12 rounded-xl border border-[#cfc7b8] text-center text-sm dark:border-[#2a3b35] dark:bg-[#15211e]"
              aria-label={t('goals.iconAria')}
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#043D2E]"
          >
            <Plus className="h-4 w-4" /> {t('goals.addGoalBtn')}
          </button>
        </form>
        )}
      </section>

      {/* Debt Payoff Section (hidden for dependent profiles) */}
      {!roleCapabilities.isDependent && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-[#ba1a1a]" />
            <h2 className="text-lg font-bold text-[#18201d] dark:text-white">
              {t('goals.debtSection')}
            </h2>
          </div>

          {/* Snowball vs Avalanche Simulator */}
          {state.debts.some((d) => d.currentBalance > 0) && (
            <div className="wdw-card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#18201d] dark:text-white">
                    {t('goals.simTitle')}
                  </h3>
                  <p className="text-xs text-[#404944] dark:text-[#707974]">
                    {t('goals.simDesc')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label
                    htmlFor="extra-debt-slider"
                    className="text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
                  >
                    {t('goals.extraSliderLabel')}
                  </label>
                  <input
                    id="extra-debt-slider"
                    type="range"
                    min={0}
                    max={1500}
                    step={25}
                    value={extraDebtPayment}
                    onChange={(e) => setExtraDebtPayment(Number(e.target.value))}
                    className="w-32 accent-blue-600"
                  />
                  <span className="min-w-[72px] rounded-lg bg-[#f2ede3] px-2.5 py-1 text-right text-xs font-extrabold text-[#064E3B] dark:bg-[#004d47]/40 dark:text-[#9cf2e8]">
                    +{t('goals.perMo', {
                      amt: formatMoney(extraDebtPayment, baseCurrency, privacyMode),
                    })}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  {
                    label: t('goals.baselineCard'),
                    sim: debtComparison.baseline,
                    savedInterest: 0,
                    savedMonths: 0,
                    tone: 'border-[#bfc9c3]/60 bg-[#f2ede3]/75 dark:border-[#24342f] dark:bg-[#1b2925]',
                  },
                  {
                    label: t('goals.snowballCard'),
                    sim: debtComparison.snowball,
                    savedInterest: debtComparison.interestSavedSnowball,
                    savedMonths: debtComparison.monthsSavedSnowball,
                    tone: 'border-[#0F766E]/25 bg-[#f2ede3] dark:border-[#0F766E]/50 dark:bg-[#004d47]/40',
                  },
                  {
                    label: t('goals.avalancheCard'),
                    sim: debtComparison.avalanche,
                    savedInterest: debtComparison.interestSavedAvalanche,
                    savedMonths: debtComparison.monthsSavedAvalanche,
                    tone: 'border-emerald-200 bg-[#b0f0d6]/30 dark:border-emerald-900/60 dark:bg-emerald-950/20',
                  },
                ].map((card) => (
                  <div key={card.label} className={`rounded-xl border p-4 ${card.tone}`}>
                    <div className="text-xs font-bold text-[#18201d] dark:text-[#f2f5f3]">
                      {card.label}
                    </div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-numeric text-xl font-bold text-[#18201d] dark:text-white">
                        {card.sim.monthsToPayoff === null
                          ? t('goals.monthsMax')
                          : t('goals.monthsVal', { m: card.sim.monthsToPayoff })}
                      </span>
                      <span className="text-xs font-semibold text-[#404944]">
                        {t('goals.interestVal', {
                          amt: formatMoney(card.sim.totalInterestPaid, baseCurrency, privacyMode),
                        })}
                      </span>
                    </div>
                    {card.savedMonths > 0 || card.savedInterest > 0 ? (
                      <div className="mt-1.5 text-xs font-semibold text-[#10B981] dark:text-emerald-400">
                        {t('goals.savesLine', {
                          months: card.savedMonths,
                          interest: formatMoney(card.savedInterest, baseCurrency, privacyMode),
                        })}
                      </div>
                    ) : (
                      <div className="mt-1.5 text-xs text-[#404944]">{t('goals.minSchedule')}</div>
                    )}
                    {card.sim.payoffOrder.length > 0 && (
                      <div className="mt-2 truncate text-[11px] text-[#404944] dark:text-[#707974]">
                        {t('goals.orderLabel')}{' '}
                        {card.sim.payoffOrder
                          .map((p) => `${entityText(p.name)} (${t('goals.monthShort')} ${p.payoffMonth})`)
                          .join(' → ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.debts.map((debt) => {
              const paidPct =
                debt.originalAmount > 0
                  ? Math.round(
                      ((debt.originalAmount - debt.currentBalance) / debt.originalAmount) * 100
                    )
                  : 0;
              const monthsLeft = debtPayoffMonths(debt);
              const isPaying = payDebtId === debt.id;
              const isEditingDebt = editingDebtId === debt.id && debtDraft;

              return (
                <div
                  key={debt.id}
                  className="wdw-card p-5"
                >
                  {isEditingDebt ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={debtDraft.name}
                          onChange={(e) =>
                            setDebtDraft((d) => (d ? { ...d, name: e.target.value } : d))
                          }
                          className="rounded-lg border border-[#cfc7b8] px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                        />
                        <input
                          type="text"
                          value={debtDraft.lender}
                          onChange={(e) =>
                            setDebtDraft((d) => (d ? { ...d, lender: e.target.value } : d))
                          }
                          className="rounded-lg border border-[#cfc7b8] px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                        />
                        <input
                          type="number"
                          min="0"
                          value={debtDraft.currentBalance}
                          onChange={(e) =>
                            setDebtDraft((d) =>
                              d ? { ...d, currentBalance: e.target.value } : d
                            )
                          }
                          className="rounded-lg border border-[#cfc7b8] px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                        />
                        <div className="flex gap-2">
                          <input
                            type="number"
                            step="0.1"
                            value={debtDraft.interestRateApr}
                            onChange={(e) =>
                              setDebtDraft((d) =>
                                d ? { ...d, interestRateApr: e.target.value } : d
                              )
                            }
                            className="w-1/2 rounded-lg border border-[#cfc7b8] px-2 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          />
                          <input
                            type="number"
                            value={debtDraft.minimumPayment}
                            onChange={(e) =>
                              setDebtDraft((d) =>
                                d ? { ...d, minimumPayment: e.target.value } : d
                              )
                            }
                            className="w-1/2 rounded-lg border border-[#cfc7b8] px-2 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDebtId(null);
                            setDebtDraft(null);
                          }}
                          className="rounded-lg border border-[#bfc9c3]/60 px-3 py-1 text-xs font-semibold text-[#404944] dark:border-[#2a3b35] dark:text-[#bfc9c3]"
                        >
                          {t('layout.cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveDebtEdit(debt)}
                          className="rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#043D2E]"
                        >
                          {t('common.save')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[#18201d] dark:text-white">
                        {entityText(debt.name)}
                      </h3>
                      <p className="text-xs text-[#404944] dark:text-[#707974]">
                        {t('goals.aprMinLine', {
                          lender: entityText(debt.lender),
                          apr: debt.interestRateApr,
                          amt: formatMoney(debt.minimumPayment, baseCurrency, privacyMode),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startEditDebt(debt)}
                        className="rounded p-1 text-[#707974] hover:bg-[#e8e1d5] hover:text-[#0F766E] dark:hover:bg-[#1b2925]"
                        aria-label={t('goals.editDebtAria', { name: debt.name })}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDebt(debt.id)}
                        className="rounded p-1 text-[#707974] hover:text-[#ba1a1a]"
                        aria-label={t('goals.deleteDebtAria', { name: debt.name })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span className="text-[#ba1a1a] dark:text-rose-400">
                        {t('goals.remainingDebt', {
                          amt: formatMoney(debt.currentBalance, baseCurrency, privacyMode),
                        })}
                      </span>
                      <span className="text-[#404944]">
                        {t('goals.paidPct', { pct: paidPct })} •{' '}
                        {monthsLeft === null
                          ? t('goals.payTooLow')
                          : t('goals.moLeft', { m: monthsLeft })}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e8e1d5] dark:bg-[#15211e]">
                      <div
                        className="h-full rounded-full bg-[#064E3B] transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, paidPct))}%` }}
                      />
                    </div>
                  </div>

                  {roleCapabilities.canWriteLedger && (
                    <div className="mt-4 border-t border-[#e6dfd2] pt-3 dark:border-[#24342f]">
                      {isPaying ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            className="w-28 rounded-lg border border-[#cfc7b8] px-2.5 py-1 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              recordDebtPayment(
                                debt.id,
                                parseFloat(payAmount) || 0,
                                debt.accountId ?? state.accounts[0]?.id ?? '',
                                debt.ownerId
                              );
                              setPayDebtId(null);
                            }}
                            className="rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-semibold text-white"
                          >
                            {t('goals.postPayment')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayDebtId(null)}
                            className="text-xs text-[#404944]"
                          >
                            {t('layout.cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPayDebtId(debt.id);
                            setPayAmount(String(debt.minimumPayment));
                          }}
                          className="rounded-xl bg-[#e8e1d5] px-3.5 py-1.5 text-xs font-bold text-[#18201d] hover:bg-[#064E3B] hover:text-white dark:bg-[#15211e] dark:text-[#f2f5f3]"
                        >
                          {t('goals.recordDebtPay')}
                        </button>
                      )}
                    </div>
                  )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {roleCapabilities.canWriteLedger && (
            <form
              onSubmit={handleAddDebt}
              className="grid grid-cols-1 gap-3 wdw-card p-4 sm:grid-cols-6"
            >
            <input
              type="text"
              required
              value={debtName}
              onChange={(e) => setDebtName(e.target.value)}
              placeholder={t('goals.loanNamePlaceholder')}
              className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs sm:col-span-2 dark:border-[#2a3b35] dark:bg-[#15211e]"
            />
            <input
              type="text"
              value={debtLender}
              onChange={(e) => setDebtLender(e.target.value)}
              placeholder={t('goals.lenderPlaceholder')}
              className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
            />
            <input
              type="number"
              min="1"
              required
              value={debtBalance}
              onChange={(e) => setDebtBalance(e.target.value)}
              placeholder={t('goals.balancePlaceholder')}
              className="rounded-xl border border-[#cfc7b8] px-3 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
            />
            <div className="flex gap-2">
              <input
                type="number"
                step="0.1"
                value={debtApr}
                onChange={(e) => setDebtApr(e.target.value)}
                placeholder={t('goals.aprPlaceholder')}
                className="w-1/2 rounded-xl border border-[#cfc7b8] px-2 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
              <input
                type="number"
                value={debtMinPay}
                onChange={(e) => setDebtMinPay(e.target.value)}
                placeholder={t('goals.minMoPlaceholder')}
                className="w-1/2 rounded-xl border border-[#cfc7b8] px-2 py-2 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#ba1a1a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#93000a]"
            >
              <Plus className="h-4 w-4" /> {t('goals.addLoanBtn')}
            </button>
          </form>
          )}
        </section>
      )}
    </div>
  );
};
