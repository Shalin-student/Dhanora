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
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#18201d]/12 pb-3.5 dark:border-[#2a3b35]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-editorial text-base font-bold text-[#003527] sm:text-lg dark:text-[#b0f0d6]">
              {entityText(sampleState.settings.householdName)}
            </span>
            <span className="rounded-full border border-[#d97706]/30 bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#78350F] dark:border-[#f59e0b]/40 dark:bg-[#904d00]/35 dark:text-[#fde68a]">
              {t('layout.sampleBadge')}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-[#4a544f] dark:text-[#b7c4be]">
            {t('pub.sampleStatementEyebrow')} ·{' '}
            <strong className="font-semibold text-[#18201d] dark:text-[#f2f5f3]">{monthLabel}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => updateSettings({ privacyMode: !privacyMode })}
          aria-pressed={privacyMode}
          className="wdw-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
        >
          {privacyMode ? (
            <EyeOff className="h-3.5 w-3.5 text-[#d97706]" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-[#003527] dark:text-[#8fd3bb]" />
          )}
          <span>{privacyMode ? t('pub.maskToggleShow') : t('pub.maskToggleHide')}</span>
        </button>
      </div>

      {/* Unified Ruled Account-Book Summary Strip */}
      <div className="mt-4 grid grid-cols-1 divide-y divide-[#18201d]/10 overflow-hidden rounded-xl border border-[#18201d]/12 bg-white min-[460px]:grid-cols-3 min-[460px]:divide-x min-[460px]:divide-y-0 dark:divide-[#2a3b35] dark:border-[#2a3b35] dark:bg-[#15211e]">
        <div className="flex items-baseline justify-between px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5">
          <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
            {t('pub.statementMoneyIn')}
          </div>
          <div className="font-numeric text-right text-base font-bold whitespace-nowrap text-[#003527] min-[460px]:mt-1.5 sm:text-xl dark:text-[#b0f0d6]">
            {formatMoney(summary.income, 'INR', privacyMode)}
          </div>
        </div>

        <div className="flex items-baseline justify-between px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5">
          <div className="label-caps text-[#4a544f] dark:text-[#b7c4be]">
            {t('pub.statementMoneyOut')}
          </div>
          <div
            className={`font-numeric text-right text-base font-bold whitespace-nowrap text-[#18201d] min-[460px]:mt-1.5 sm:text-xl dark:text-white ${
              sampleAmulBillAdded ? 'wdw-total-pulse rounded-md px-1' : ''
            }`}
          >
            {formatMoney(summary.expense, 'INR', privacyMode)}
          </div>
        </div>

        <div className="flex items-baseline justify-between bg-[#003527]/[0.04] px-3.5 py-2.5 min-[460px]:block min-[460px]:p-3.5 dark:bg-[#064e3b]/30">
          <div className="label-caps text-[#003527] dark:text-[#b0f0d6]">
            {t('pub.statementRemaining')}
          </div>
          <div
            className={`font-numeric text-right text-base font-bold whitespace-nowrap text-[#003527] min-[460px]:mt-1.5 sm:text-xl dark:text-[#b0f0d6] ${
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
        <p className="text-xs font-medium text-[#4a544f] dark:text-[#b7c4be]">
          {t('pub.statementInspectPrompt')}
        </p>

        <div className="mt-2.5 divide-y divide-[#18201d]/8 overflow-hidden rounded-xl border border-[#18201d]/12 bg-white dark:divide-[#2a3b35] dark:border-[#2a3b35] dark:bg-[#15211e]">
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
                      ? 'border-l-[3px] border-l-[#d97706] bg-[#FEF3C7]/75 text-[#78350F] dark:bg-[#904d00]/30 dark:text-[#fde68a]'
                      : 'border-l-[3px] border-l-transparent hover:bg-[#f7f4ee] dark:hover:bg-[#1b2925]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-base" aria-hidden="true">
                      {row.category.icon}
                    </span>
                    <span className="break-words text-sm font-semibold text-[#18201d] dark:text-white">
                      {label}
                    </span>
                    {isGroceries && !isSelected && (
                      <span className="hidden rounded-full bg-[#f2ede3] px-2 py-0.5 text-[10px] font-semibold text-[#4a544f] sm:inline-block dark:bg-[#20312c] dark:text-[#b7c4be]">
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
                    <span className="font-numeric text-right text-sm font-bold text-[#18201d] dark:text-white">
                      {formatMoney(row.spent, 'INR', privacyMode)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#6c7570] transition-transform ${
                        isSelected ? 'rotate-180 text-[#904d00] dark:text-[#fde68a]' : ''
                      }`}
                    />
                  </span>
                </button>

                {isSelected && (
                  <div
                    className="wdw-panel-reveal border-t border-[#d97706]/25 border-l-[3px] border-l-[#d97706] bg-[#fdfbf7] px-3.5 py-3 dark:border-[#904d00]/45 dark:bg-[#121c19]"
                    aria-label={`${label} breakdown`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#78350F] dark:text-[#fde68a]">
                      <span>
                        {t('dash.catEntriesTotal', {
                          count: expandedEntries.length,
                          total: formatMoney(row.spent, 'INR', privacyMode),
                        })}
                      </span>
                      <span>{activeCategory ? monthLabel : ''}</span>
                    </div>
                    <ul className="divide-y divide-[#18201d]/8 overflow-hidden rounded-lg border border-[#18201d]/10 bg-white dark:divide-[#2a3b35] dark:border-[#2a3b35] dark:bg-[#15211e]">
                      {expandedEntries.map(({ tx, amount }) => {
                        const member = membersById.get(tx.memberId);
                        return (
                          <li
                            key={tx.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#18201d] dark:text-white">
                                {entityText(tx.merchant)}
                              </div>
                              <div className="text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                                {localizeShortDay(tx.date, language)}
                                {member ? ` · ${memName(member)}` : ''}
                              </div>
                            </div>
                            <span className="font-numeric shrink-0 text-right font-bold text-[#18201d] dark:text-white">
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
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#18201d]/10 pt-3 dark:border-[#2a3b35]">
        <span className="text-xs text-[#4a544f] dark:text-[#b7c4be]">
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
