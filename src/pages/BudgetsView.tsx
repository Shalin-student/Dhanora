import React, { useState } from 'react';
import { AlertCircle, ArrowUpRight, CheckCircle, Gauge, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { BudgetBucket, Category } from '../types/finance';
import {
  compute503020Breakdown,
  computeCategorySpending,
} from '../utils/calculations';
import {
  computeBudgetPace,
  computeCategoryEnvelopesWithRollover,
  computeZeroBasedSummary,
} from '../utils/forecast';
import { formatMoney } from '../utils/currency';
import { useI18n } from '../i18n/useI18n';

export const BudgetsView: React.FC = () => {
  const {
    state,
    roleCapabilities,
    selectedMonth,
    selectedMemberId,
    upsertCategory,
    deleteCategory,
    openLedgerForCategory,
  } = useFinance();
  const { baseCurrency, privacyMode } = state.settings;
  const { language, t, formatMonth, catName, bucketLabel } = useI18n();

  const [plannerMode, setPlannerMode] = useState<'50-30-20' | 'zero-based'>('50-30-20');
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('📦');
  const [newType, setNewType] = useState<'expense' | 'income'>('expense');
  const [newBucket, setNewBucket] = useState<BudgetBucket>('wants');
  const [newBudget, setNewBudget] = useState('300');
  const [newRollover, setNewRollover] = useState(false);

  const envelopeList = computeCategoryEnvelopesWithRollover(
    state.transactions,
    state.categories,
    selectedMonth,
    selectedMemberId
  );
  const incomeList = computeCategorySpending(
    state.transactions,
    state.categories,
    selectedMonth,
    'income',
    selectedMemberId
  );
  const rule503020 = compute503020Breakdown(
    state.transactions,
    state.categories,
    selectedMonth,
    selectedMemberId
  );
  const zeroBased = computeZeroBasedSummary(state, selectedMonth, selectedMemberId);

  const totalBaseBudgeted = envelopeList.reduce((s, item) => s + item.baseBudget, 0);
  const totalAvailableBudget = envelopeList.reduce((s, item) => s + item.availableBudget, 0);
  const totalSpent = envelopeList.reduce((s, item) => s + item.spent, 0);
  const overallPct =
    totalAvailableBudget > 0 ? Math.round((totalSpent / totalAvailableBudget) * 100) : 0;
  const pace = computeBudgetPace(selectedMonth, totalAvailableBudget, totalSpent);

  const handleBudgetUpdate = (cat: Category, nextLimit: number) => {
    upsertCategory({
      ...cat,
      budgetLimit: Math.max(0, nextLimit),
    });
  };

  const handleToggleRollover = (cat: Category) => {
    upsertCategory({
      ...cat,
      rollover: !cat.rollover,
    });
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    upsertCategory({
      id: `cat-${Date.now()}`,
      name: newName.trim(),
      type: newType,
      icon: newIcon || '🏷️',
      color: newType === 'income' ? '#10b981' : '#3b82f6',
      bucket: newType === 'expense' ? newBucket : undefined,
      budgetLimit: newType === 'expense' ? parseFloat(newBudget) || 0 : undefined,
      rollover: newType === 'expense' ? newRollover : false,
    });
    setNewName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-primary-ink sm:text-[32px] sm:leading-[40px] dark:text-ink">
            {t('bgt.title')}
          </h1>
          <p className="text-sm text-muted">
            {t('bgt.subtitle', { month: formatMonth(selectedMonth) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-line bg-white p-1 dark:bg-card">
            <button
              type="button"
              onClick={() => setPlannerMode('50-30-20')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                plannerMode === '50-30-20'
                  ? 'bg-primary text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {t('bgt.mode503020')}
            </button>
            <button
              type="button"
              onClick={() => setPlannerMode('zero-based')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                plannerMode === 'zero-based'
                  ? 'bg-primary text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {t('bgt.modeZeroBased')}
            </button>
          </div>

          <div className="wdw-card px-4 py-2.5 text-right">
            <div className="label-caps text-muted">
              {t('bgt.totalUsedLabel')}
            </div>
            <div className="font-numeric text-base font-bold text-ink dark:text-white">
              {formatMoney(totalSpent, baseCurrency, privacyMode)} /{' '}
              {formatMoney(totalAvailableBudget, baseCurrency, privacyMode)}{' '}
              <span
                className={`ml-1 text-xs ${
                  overallPct > 100 ? 'text-expense' : overallPct > 85 ? 'text-warn' : 'text-accent-ink'
                }`}
              >
                ({overallPct}%)
              </span>
            </div>
            {totalAvailableBudget !== totalBaseBudgeted && (
              <div className="font-numeric text-[10px] font-semibold text-accent-ink">
                {t('bgt.includesRollover', {
                  amt: `${totalAvailableBudget - totalBaseBudgeted >= 0 ? '+' : ''}${formatMoney(
                    totalAvailableBudget - totalBaseBudgeted,
                    baseCurrency,
                    privacyMode
                  )}`,
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Month Pace & Daily Safe-to-Spend */}
      <div className="wdw-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-accent-ink dark:bg-primary/50">
            <Gauge className="h-5 w-5" />
          </span>
          <div>
            <div className="label-caps text-muted">
              {t('bgt.monthElapsed')}
            </div>
            <div className="font-numeric text-sm font-bold text-ink dark:text-white">
              {t('bgt.dayOfMonth', {
                elapsed: pace.elapsedDays,
                total: pace.daysInMonth,
                pct: pace.monthElapsedPct,
              })}
            </div>
          </div>
        </div>

        <div>
          <div className="label-caps text-muted">
            {t('bgt.spendingPace')}
          </div>
          <div
            className={`font-numeric text-sm font-bold ${
              pace.paceDelta >= 0
                ? 'text-accent-ink'
                : 'text-warn'
            }`}
          >
            {pace.paceDelta >= 0
              ? t('bgt.underPace', { amt: formatMoney(pace.paceDelta, baseCurrency, privacyMode) })
              : t('bgt.overPace', {
                  amt: formatMoney(Math.abs(pace.paceDelta), baseCurrency, privacyMode),
                })}
          </div>
          <div className="font-numeric text-[11px] text-muted">
            {t('bgt.spentVsElapsed', {
              used: pace.budgetUsedPct,
              elapsed: pace.monthElapsedPct,
            })}
          </div>
        </div>

        <div>
          <div className="label-caps text-muted">
            {t('bgt.dailySafe')}
          </div>
          <div className="font-numeric text-sm font-bold text-accent-ink">
            {t('bgt.perDay', { amt: formatMoney(pace.dailySafeToSpend, baseCurrency, privacyMode) })}
          </div>
          <div className="font-numeric text-[11px] text-muted">
            {t('bgt.daysRemaining', { days: pace.remainingDays })}
          </div>
        </div>
      </div>

      {/* 50/30/20 Overview OR Zero-Based Allocation */}
      {plannerMode === '50-30-20' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              title: t('bgt.needsBox'),
              pct: rule503020.needsPct,
              amount: rule503020.needs,
              desc: t('bgt.needsDesc'),
              tone: 'border-accent-line/20 bg-accent-soft dark:border-accent-line dark:bg-primary/25',
            },
            {
              title: t('bgt.wantsBox'),
              pct: rule503020.wantsPct,
              amount: rule503020.wants,
              desc: t('bgt.wantsDesc'),
              tone: 'border-warn-line bg-warn-soft',
            },
            {
              title: t('bgt.savingsBox'),
              pct: rule503020.savingsPct,
              amount: rule503020.savings,
              desc: t('bgt.savingsDesc'),
              tone: 'border-accent-line/30 bg-accent-soft dark:border-accent-line dark:bg-primary/25',
            },
          ].map((box) => (
            <div key={box.title} className={`rounded-2xl border p-5 ${box.tone}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  {box.title}
                </span>
                <span className="font-numeric text-lg font-bold text-ink dark:text-white">
                  {box.pct}%
                </span>
              </div>
              <div className="font-numeric mt-1 text-sm font-bold text-accent-ink">
                {formatMoney(box.amount, baseCurrency, privacyMode)}
              </div>
              <p className="mt-1 text-xs text-muted">{box.desc}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="wdw-card p-5">
            <div className="label-caps text-muted">{t('bgt.zbIncome')}</div>
            <div className="font-numeric mt-1 text-xl font-bold text-accent-ink">
              {formatMoney(zeroBased.monthlyIncome, baseCurrency, privacyMode)}
            </div>
            <p className="mt-1 text-xs text-muted">{t('bgt.zbIncomeDesc')}</p>
          </div>
          <div className="wdw-card p-5">
            <div className="label-caps text-muted">{t('bgt.zbAssigned')}</div>
            <div className="font-numeric mt-1 text-xl font-bold text-accent-ink">
              {formatMoney(zeroBased.totalAssigned, baseCurrency, privacyMode)} ({zeroBased.assignedPct}%)
            </div>
            <p className="mt-1 text-xs text-muted">{t('bgt.zbAssignedDesc')}</p>
          </div>
          <div
            className={`rounded-2xl border p-5 ${
              zeroBased.unassigned === 0
                ? 'border-accent-line/35 bg-accent-soft dark:border-accent-line dark:bg-primary/30'
                : zeroBased.unassigned > 0
                ? 'border-warn-line bg-warn-soft'
                : 'border-expense/30 bg-expense-soft'
            }`}
          >
            <div className="label-caps text-muted">
              {zeroBased.unassigned >= 0 ? t('bgt.leftToAssign') : t('bgt.overAssigned')}
            </div>
            <div className="font-numeric mt-1 text-xl font-bold text-ink dark:text-white">
              {formatMoney(Math.abs(zeroBased.unassigned), baseCurrency, privacyMode)}
            </div>
            <p className="mt-1 text-xs text-muted">
              {zeroBased.unassigned === 0
                ? t('bgt.zbZero')
                : zeroBased.unassigned > 0
                ? t('bgt.zbPositive')
                : t('bgt.zbNegative')}
            </p>
          </div>
        </div>
      )}

      {/* Expense Budgets Grid */}
      <div className="wdw-card p-6">
        <h2 className="mb-4 text-base font-semibold text-ink dark:text-white">
          {t('bgt.envelopesTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {envelopeList.map(
            ({ category, baseBudget, rolloverAmount, availableBudget, spent, remaining, percentage }) => {
              const over = availableBudget > 0 && spent > availableBudget;
              const warn = availableBudget > 0 && !over && percentage >= 80;
              const label = catName(category);

              return (
                <div
                  key={category.id}
                  className="rounded-xl border border-line-subtle bg-surface/50 p-4 dark:bg-card/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-warn-soft text-lg">
                        {category.icon}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-ink dark:text-white">
                          <span>{label}</span>
                          {over ? (
                            <AlertCircle className="h-4 w-4 text-expense" />
                          ) : (
                            <CheckCircle className="h-3.5 w-3.5 text-accent-ink" />
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted">
                          <span className="uppercase">{bucketLabel(category.bucket ?? 'wants')}</span>
                          <span>•</span>
                          {roleCapabilities.canWriteLedger ? (
                            <button
                              type="button"
                              onClick={() => handleToggleRollover(category)}
                              className={`inline-flex items-center gap-1 font-medium ${
                                category.rollover ? 'text-accent-ink' : ''
                              }`}
                            >
                              <RefreshCw className="h-3 w-3" />
                              {category.rollover ? t('bgt.rolloverOn') : t('bgt.rolloverOff')}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <RefreshCw className="h-3 w-3" />
                              {category.rollover ? t('bgt.rolloverOn') : t('bgt.rolloverOff')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-muted">{t('bgt.limitLabel')}</label>
                      {roleCapabilities.canWriteLedger ? (
                        <>
                          <input
                            type="number"
                            min="0"
                            step="10"
                            value={baseBudget}
                            onChange={(e) =>
                              handleBudgetUpdate(category, parseFloat(e.target.value) || 0)
                            }
                            aria-label={t('bgt.limitAria', { name: category.name })}
                            className="font-numeric w-24 rounded-lg border border-line bg-white px-2 py-1 text-right text-xs font-bold text-ink dark:bg-card dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => deleteCategory(category.id)}
                            className="rounded p-1 text-muted hover:text-expense"
                            aria-label={t('bgt.deleteAria', { name: category.name })}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="font-numeric text-xs font-bold text-ink dark:text-white">
                          {formatMoney(baseBudget, baseCurrency, privacyMode)}
                        </span>
                      )}
                    </div>
                  </div>

                  {category.rollover && rolloverAmount !== 0 && (
                    <div className="font-numeric mt-2 flex items-center justify-between rounded-lg bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-primary-ink dark:bg-primary/40 dark:text-accent-ink">
                      <span>
                        {t('bgt.rolloverAmt', {
                          amt: `${rolloverAmount >= 0 ? '+' : ''}${formatMoney(
                            rolloverAmount,
                            baseCurrency,
                            privacyMode
                          )}`,
                        })}
                      </span>
                      <span>
                        {t('bgt.availableAmt', {
                          amt: formatMoney(availableBudget, baseCurrency, privacyMode),
                        })}
                      </span>
                    </div>
                  )}

                  <div className="mt-3">
                    <div className="font-numeric mb-1 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          openLedgerForCategory(category.id, {
                            view: 'budgets',
                            month: selectedMonth,
                            memberId: selectedMemberId,
                            categoryId: category.id,
                            scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
                          })
                        }
                        aria-label={
                          language === 'gu'
                            ? `${label} નોંધો લેજરમાં જુઓ`
                            : `Inspect ${label} entries in Ledger`
                        }
                        className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-left font-semibold text-primary-ink underline decoration-accent-line/35 underline-offset-2 transition hover:bg-primary/8 dark:text-accent-ink dark:decoration-accent-line/40 dark:hover:bg-primary/40"
                      >
                        <span>
                          {t('bgt.spentAmt', { amt: formatMoney(spent, baseCurrency, privacyMode) })}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      </button>
                      <span
                        className={`font-semibold ${
                          over
                            ? 'text-expense'
                            : warn
                            ? 'text-warn'
                            : 'text-accent-ink'
                        }`}
                      >
                        {remaining >= 0
                          ? t('bgt.leftAmt', { amt: formatMoney(remaining, baseCurrency, privacyMode) })
                          : t('bgt.overAmt', {
                              amt: formatMoney(Math.abs(remaining), baseCurrency, privacyMode),
                            })}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-low">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-expense' : warn ? 'bg-warn-line' : 'bg-accent'
                        }`}
                        style={{ width: `${Math.min(100, percentage)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>

      {/* Income Streams + Add Category */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="wdw-card p-6">
          <h2 className="mb-4 text-base font-semibold text-ink dark:text-white">
            {t('bgt.incomeStreams', { month: formatMonth(selectedMonth) })}
          </h2>
          <div className="space-y-2.5">
            {incomeList.map(({ category, spent }) => (
              <div
                key={category.id}
                className="wdw-surface-tier flex items-center justify-between rounded-xl px-3.5 py-2.5"
              >
                <span className="text-sm font-semibold">
                  {category.icon} {catName(category)}
                </span>
                <span className="font-numeric text-sm font-bold text-accent-ink">
                  +{formatMoney(spent, baseCurrency, privacyMode)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {roleCapabilities.canWriteLedger && (
          <form
            onSubmit={handleAddCategory}
            className="wdw-card p-6"
          >
          <h2 className="mb-4 text-base font-semibold text-ink dark:text-white">
            {t('bgt.createCat')}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                {t('bgt.catName')}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('bgt.catNamePlaceholder')}
                className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs dark:bg-card"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  {t('bgt.icon')}
                </label>
                <input
                  type="text"
                  value={newIcon}
                  onChange={(e) => setNewIcon(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-center text-sm dark:bg-card"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  {t('bgt.type')}
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as 'expense' | 'income')}
                  className="min-h-[40px] w-full rounded-lg border border-line bg-white px-2.5 py-2 text-xs dark:bg-card"
                >
                  <option value="expense">{t('tx.expense')}</option>
                  <option value="income">{t('tx.income')}</option>
                </select>
              </div>
            </div>

            {newType === 'expense' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    {t('bgt.group503020')}
                  </label>
                  <select
                    value={newBucket}
                    onChange={(e) => setNewBucket(e.target.value as BudgetBucket)}
                    className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs dark:bg-card"
                  >
                    <option value="needs">{bucketLabel('needs')}</option>
                    <option value="wants">{bucketLabel('wants')}</option>
                    <option value="savings">{bucketLabel('savings')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    {t('bgt.monthlyLimit')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    className="font-numeric min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs dark:bg-card"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={newRollover}
                    onChange={(e) => setNewRollover(e.target.checked)}
                    className="accent-accent"
                  />
                  {t('bgt.enableRollover')}
                </label>
              </>
            )}
          </div>

          <button
            type="submit"
            className="wdw-btn-primary mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            {t('bgt.addCategory')}
          </button>
        </form>
        )}
      </div>
    </div>
  );
};
