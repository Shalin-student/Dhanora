import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { INDIAN_SAMPLE_GROCERIES_CAT_ID } from '../data/indianSampleSeed';
import { getEffectiveIndianSampleState } from '../data/sampleOverlay';
import { useFinance } from '../store/FinanceContext';
import { useI18n } from '../i18n/useI18n';
import {
  computeCategoryEntries,
  computeCategorySpending,
  computeMonthlySummary,
  todayISO,
} from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { localizeMonthLabel, localizeShortDay } from '../i18n/localize';

interface HeroProductPreviewProps {
  onExploreSampleMonth: (monthKey: string) => void;
}

export const HeroProductPreview: React.FC<HeroProductPreviewProps> = ({ onExploreSampleMonth }) => {
  const { state, selectedMonth, updateSettings, sampleAmulBillAdded } = useFinance();
  const { t, language, catName, memName, entityText } = useI18n();
  const privacyMode = state.settings.privacyMode;

  const sampleState = useMemo(
    () => getEffectiveIndianSampleState(language, sampleAmulBillAdded),
    [language, sampleAmulBillAdded]
  );
  const fallbackMonth = todayISO().slice(0, 7);

  // Use selectedMonth if user returned from exploring a different sample month that has rows
  const displayMonth = useMemo(() => {
    const check = computeMonthlySummary(sampleState.transactions, selectedMonth);
    return check.income > 0 || check.expense > 0 ? selectedMonth : fallbackMonth;
  }, [sampleState.transactions, selectedMonth, fallbackMonth]);

  const summary = useMemo(
    () => computeMonthlySummary(sampleState.transactions, displayMonth),
    [sampleState.transactions, displayMonth]
  );

  const spending = useMemo(
    () =>
      computeCategorySpending(sampleState.transactions, sampleState.categories, displayMonth, 'expense').filter(
        (c) => c.spent > 0
      ),
    [sampleState.transactions, sampleState.categories, displayMonth]
  );

  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);

  const activeCategory = useMemo(
    () => spending.find((s) => s.category.id === expandedCatId)?.category ?? null,
    [spending, expandedCatId]
  );

  const expandedEntries = useMemo(() => {
    if (!expandedCatId) return [];
    return computeCategoryEntries(sampleState.transactions, displayMonth, expandedCatId, 'expense');
  }, [sampleState.transactions, displayMonth, expandedCatId]);

  const visibleCategories = useMemo(() => {
    const top = spending.slice(0, 4);
    const hasGroceries = top.some((item) => item.category.id === INDIAN_SAMPLE_GROCERIES_CAT_ID);
    if (!hasGroceries) {
      const groceriesItem = spending.find((item) => item.category.id === INDIAN_SAMPLE_GROCERIES_CAT_ID);
      if (groceriesItem) {
        return [...top.slice(0, 3), groceriesItem];
      }
    }
    return top;
  }, [spending]);

  const membersById = useMemo(
    () => new Map(sampleState.members.map((m) => [m.id, m])),
    [sampleState.members]
  );

  const monthLabel = localizeMonthLabel(displayMonth, language, true);
  const remainingPrefix = !privacyMode && summary.netSavings > 0 ? '+' : '';

  return (
    <div className="wdw-ledger-sheet wdw-ledger-ruled overflow-hidden p-4 sm:p-6">
      {/* Ledger Folio Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-editorial text-base font-bold text-primary-ink sm:text-lg dark:text-accent-ink">
              {entityText(sampleState.settings.householdName)}
            </span>
            <span className="rounded-full border border-warn-line/30 bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn dark:border-warn-line/40">
              {t('layout.sampleBadge')}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-muted">
            {t('pub.sampleStatementEyebrow')} ·{' '}
            <strong className="font-semibold text-ink">{monthLabel}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => updateSettings({ privacyMode: !privacyMode })}
          aria-pressed={privacyMode}
          className="wdw-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
        >
          {privacyMode ? (
            <EyeOff className="h-3.5 w-3.5 text-warn" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-primary-ink dark:text-accent-ink" />
          )}
          <span>{privacyMode ? t('pub.maskToggleShow') : t('pub.maskToggleHide')}</span>
        </button>
      </div>

      {/* Unified Ruled Account-Book Summary Strip */}
      <div className="mt-4 grid grid-cols-1 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white min-[460px]:grid-cols-3 min-[460px]:divide-x min-[460px]:divide-y-0 dark:bg-card">
        <div className="flex items-baseline justify-between px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5">
          <div className="label-caps text-muted">
            {t('pub.statementMoneyIn')}
          </div>
          <div className="font-numeric text-right text-base font-bold whitespace-nowrap text-primary-ink min-[460px]:mt-1.5 sm:text-xl dark:text-accent-ink">
            {formatMoney(summary.income, 'INR', privacyMode)}
          </div>
        </div>

        <div className="flex items-baseline justify-between px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5">
          <div className="label-caps text-muted">
            {t('pub.statementMoneyOut')}
          </div>
          <div
            className={`font-numeric text-right text-base font-bold whitespace-nowrap text-ink min-[460px]:mt-1.5 sm:text-xl dark:text-white ${
              sampleAmulBillAdded ? 'wdw-total-pulse rounded-md px-1' : ''
            }`}
          >
            {formatMoney(summary.expense, 'INR', privacyMode)}
          </div>
        </div>

        <div className="flex items-baseline justify-between bg-primary/[0.04] px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5 dark:bg-primary/30">
          <div className="label-caps text-primary-ink dark:text-accent-ink">
            {t('pub.statementRemaining')}
          </div>
          <div
            className={`font-numeric text-right text-base font-bold whitespace-nowrap text-primary-ink min-[460px]:mt-1.5 sm:text-xl dark:text-accent-ink ${
              sampleAmulBillAdded ? 'wdw-total-pulse rounded-md px-1' : ''
            }`}
          >
            {remainingPrefix}
            {formatMoney(summary.netSavings, 'INR', privacyMode)}
          </div>
        </div>
      </div>

      {/* Interactive Category Rows */}
      <div className="mt-4">
        <p className="text-xs font-medium text-muted">
          {t('pub.statementInspectPrompt')}
        </p>

        <div className="mt-2.5 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white dark:bg-card">
          {visibleCategories.map((row) => {
            const isSelected = expandedCatId === row.category.id;
            const isGroceries = row.category.id === INDIAN_SAMPLE_GROCERIES_CAT_ID;
            const label = catName(row.category);
            return (
              <div key={row.category.id}>
                <button
                  type="button"
                  onClick={() => setExpandedCatId(isSelected ? null : row.category.id)}
                  aria-expanded={isSelected}
                  className={`flex min-h-[46px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? 'border-l-[3px] border-l-warn-line bg-warn-soft text-warn'
                      : 'border-l-[3px] border-l-transparent hover:bg-surface dark:hover:bg-surface-low'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-base" aria-hidden="true">
                      {row.category.icon}
                    </span>
                    <span className="break-words text-sm font-semibold text-ink dark:text-white">
                      {label}
                    </span>
                    {isGroceries && !isSelected && (
                      <span className="hidden rounded-full bg-surface-low px-2 py-0.5 text-[10px] font-semibold text-muted sm:inline-block dark:bg-surface-high">
                        {sampleAmulBillAdded
                          ? language === 'gu'
                            ? '૪ નોંધો'
                            : '4 entries'
                          : language === 'gu'
                          ? '૩ નોંધો'
                          : '3 entries'}
                      </span>
                    )}
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-numeric text-right text-sm font-bold text-ink dark:text-white">
                      {formatMoney(row.spent, 'INR', privacyMode)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-muted transition-transform ${
                        isSelected ? 'rotate-180 text-warn' : ''
                      }`}
                    />
                  </span>
                </button>

                {isSelected && (
                  <div
                    className="wdw-panel-reveal border-t border-warn-line/25 border-l-[3px] border-l-warn-line bg-card px-3.5 py-3 dark:border-warn-line/45"
                    aria-label={`${label} breakdown`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-warn">
                      <span>
                        {t('dash.catEntriesTotal', {
                          count: expandedEntries.length,
                          total: formatMoney(row.spent, 'INR', privacyMode),
                        })}
                      </span>
                      <span>{activeCategory ? monthLabel : ''}</span>
                    </div>
                    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white dark:bg-card">
                      {expandedEntries.map(({ tx, amount }) => {
                        const member = membersById.get(tx.memberId);
                        return (
                          <li
                            key={tx.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-ink dark:text-white">
                                {entityText(tx.merchant)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {localizeShortDay(tx.date, language)}
                                {member ? ` · ${memName(member)}` : ''}
                              </div>
                            </div>
                            <span className="font-numeric shrink-0 text-right font-bold text-ink dark:text-white">
                              {formatMoney(amount, 'INR', privacyMode)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Direct destination link into Sample Household */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-xs text-muted">
          {t('dash.sampleContextDesc')}
        </span>
        <button
          type="button"
          onClick={() => onExploreSampleMonth(displayMonth)}
          className="wdw-btn-quiet inline-flex min-h-[38px] items-center gap-1.5 px-2.5 text-xs font-bold"
        >
          <span>{t('pub.statementOpenFull')}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
