import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileImage,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { TransactionStatus, TransactionType } from '../types/finance';
import { formatMoney } from '../utils/currency';
import { shiftMonth } from '../utils/calculations';
import { localizeMonthLabel } from '../i18n/localize';
import {
  INDIAN_BANK_CSV_PRESETS,
  buildMappingForBankPreset,
  detectBankCsvPreset,
  detectCsvDuplicates,
  exportTransactionsToCsv,
  mapCsvRowsToTransactions,
  parseCsvText,
  validateCsvPreviewRows,
  type CsvColumnMapping,
} from '../utils/csv';
import { MemberRoleAvatar } from '../components/WdwPrimitives';
import { VirtualList } from '../design-system/VirtualList';
import { useServerTransactionsQuery } from '../features/ledger/useServerTransactionsQuery';
import { useI18n } from '../i18n/useI18n';

const PAGE_SIZE = 20;

export const TransactionsView: React.FC = () => {
  const {
    state,
    authSession,
    syncStatus,
    getAuthSyncConfig,
    roleCapabilities,
    selectedMonth,
    setSelectedMonth,
    selectedMemberId,
    openQuickAdd,
    openReceiptPreview,
    toggleTransactionStatus,
    markTransactionsStatus,
    deleteTransactions,
    importTransactions,
    upsertCsvPreset,
    deleteCsvPreset,
    lastSaveNotice,
    dismissLastSaveNotice,
    ledgerLaunchFilter,
    returnFromLedgerToOverview,
  } = useFinance();
  const { language, t, formatMonth, catName, accName, memName, entityText, txStatusLabel } =
    useI18n();

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(
    () => ledgerLaunchFilter?.categoryId ?? 'all'
  );
  const [accountFilter, setAccountFilter] = useState<string>(
    () => ledgerLaunchFilter?.accountId ?? 'all'
  );
  const [monthScope, setMonthScope] = useState<'selected' | 'all'>(() =>
    ledgerLaunchFilter?.accountId && !ledgerLaunchFilter?.categoryId ? 'all' : 'selected'
  );
  const hasReturnToOverview = Boolean(ledgerLaunchFilter?.returnTo);

  useEffect(() => {
    if (ledgerLaunchFilter?.categoryId) {
      setCategoryFilter(ledgerLaunchFilter.categoryId);
      setMonthScope('selected');
    }
    if (ledgerLaunchFilter?.accountId) {
      setAccountFilter(ledgerLaunchFilter.accountId);
      if (!ledgerLaunchFilter.categoryId) {
        setCategoryFilter('all');
        setMonthScope('all');
      }
    }
  }, [ledgerLaunchFilter]);
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'merchant'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [forceVirtualMode, setForceVirtualMode] = useState<boolean | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobileViewport(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // CSV Import Modal state
  const [csvRows, setCsvRows] = useState<string[][] | null>(null);
  const [csvImportCount, setCsvImportCount] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [presetName, setPresetName] = useState('');
  const [detectedBankLabel, setDetectedBankLabel] = useState<string | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateCol: 0,
    merchantCol: 1,
    amountCol: 2,
    typeCol: -1,
    categoryCol: -1,
    noteCol: -1,
    debitCol: -1,
    creditCol: -1,
  });

  const csvPreview = useMemo(() => {
    if (!csvRows || csvRows.length < 2) return null;
    const candidates = mapCsvRowsToTransactions(csvRows.slice(1), mapping, {
      accountId: state.accounts[0]?.id ?? 'acc-joint',
      memberId:
        selectedMemberId === 'all'
          ? state.members[0]?.id ?? 'm-shared'
          : selectedMemberId,
      baseCurrency: state.settings.baseCurrency,
      exchangeRates: state.settings.exchangeRates,
      categories: state.categories,
      rules: state.rules ?? [],
    });
    const validation = validateCsvPreviewRows(csvRows.slice(1), mapping);
    return {
      ...detectCsvDuplicates(candidates, state.transactions),
      errors: validation.errors,
    };
  }, [
    csvRows,
    mapping,
    state.accounts,
    state.members,
    state.settings.baseCurrency,
    state.settings.exchangeRates,
    state.categories,
    state.rules,
    state.transactions,
    selectedMemberId,
  ]);

  const categoryById = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );
  const memberById = useMemo(
    () => new Map(state.members.map((m) => [m.id, m])),
    [state.members]
  );
  const accountById = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  // Optional background SWR server search query when connected to normalized v5 backend
  const serverSearchEnabled = Boolean(
    authSession && !authSession.isDemo && syncStatus === 'synced' && search.trim().length >= 2
  );
  useServerTransactionsQuery({
    config: getAuthSyncConfig(),
    householdId: authSession?.householdId,
    params: {
      q: search.trim() || undefined,
      month: monthScope === 'selected' ? selectedMonth : undefined,
      type: typeFilter,
      status: statusFilter,
      categoryId: categoryFilter,
      accountId: accountFilter,
      memberId: selectedMemberId,
      limit: 50,
      offset: 0,
    },
    enabled: serverSearchEnabled,
  });

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const qDigits = q.replace(/[₹$,~\s]/g, '');
    const qNumeric =
      qDigits.length > 0 && /^\d+(?:\.\d+)?$/.test(qDigits) ? parseFloat(qDigits) : Number.NaN;
    const factor = sortDir === 'asc' ? 1 : -1;
    return state.transactions
      .filter((tx) => {
        if (monthScope === 'selected' && !tx.date.startsWith(selectedMonth)) return false;
        if (selectedMemberId !== 'all' && tx.memberId !== selectedMemberId) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
        if (
          accountFilter !== 'all' &&
          tx.accountId !== accountFilter &&
          tx.toAccountId !== accountFilter
        ) {
          return false;
        }
        if (q) {
          const cat = categoryById.get(tx.categoryId);
          const monthKey = tx.date.slice(0, 7);
          const monthLabelFull = localizeMonthLabel(monthKey, language, true);
          const monthLabelShort = localizeMonthLabel(monthKey, language, false);
          const monthLabelEn = localizeMonthLabel(monthKey, 'en', true);
          const formattedStr = formatMoney(tx.amount, tx.currency, false);
          const hay = [
            tx.merchant,
            entityText(tx.merchant),
            tx.note,
            tx.tags.join(' '),
            tx.date,
            monthLabelFull,
            monthLabelShort,
            monthLabelEn,
            cat ? cat.name : '',
            cat ? catName(cat) : '',
            String(tx.amount),
            formattedStr,
          ]
            .join(' ')
            .toLowerCase();
          const digitsMatch =
            !Number.isNaN(qNumeric) &&
            (String(tx.amount).includes(qDigits) ||
              (qNumeric >= 50 &&
                Math.abs(tx.amount - qNumeric) / Math.max(tx.amount, qNumeric) <= 0.12));
          if (!hay.includes(q) && !digitsMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount') return (a.baseAmount - b.baseAmount) * factor;
        if (sortBy === 'merchant') return a.merchant.localeCompare(b.merchant) * factor;
        const dateCmp = a.date.localeCompare(b.date);
        return (dateCmp !== 0 ? dateCmp : a.createdAt.localeCompare(b.createdAt)) * factor;
      });
  }, [
    state.transactions,
    categoryById,
    selectedMonth,
    selectedMemberId,
    monthScope,
    typeFilter,
    statusFilter,
    categoryFilter,
    accountFilter,
    deferredSearch,
    sortBy,
    sortDir,
    language,
    catName,
    entityText,
  ]);

  const clearAllFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
    setAccountFilter('all');
  };

  const isVirtualized = forceVirtualMode ?? filtered.length > 250;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [
    selectedMonth,
    selectedMemberId,
    monthScope,
    typeFilter,
    statusFilter,
    categoryFilter,
    accountFilter,
    search,
    sortBy,
    sortDir,
  ]);

  const paginatedRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const handleSortClick = (field: 'date' | 'amount' | 'merchant') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'merchant' ? 'asc' : 'desc');
    }
  };

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.baseAmount;
      else if (tx.type === 'expense') expense += tx.baseAmount;
      else if (tx.type === 'refund') expense -= tx.baseAmount;
    }
    return { income: Number(income.toFixed(2)), expense: Number(expense.toFixed(2)), net: Number((income - expense).toFixed(2)) };
  }, [filtered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((tx) => tx.id));
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    deleteTransactions(selectedIds);
    setSelectedIds([]);
  };

  const handleBulkClear = () => {
    if (selectedIds.length === 0) return;
    markTransactionsStatus(selectedIds, 'cleared');
    setSelectedIds([]);
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(
      filtered,
      state.categories,
      state.accounts,
      state.members,
      language
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dhanora-transactions-${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const inputEl = e.target;
    setCsvError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCsvText(String(reader.result ?? ''));
        if (parsed.length > 1) {
          setCsvRows(parsed);
          setCsvImportCount(null);
          const detected = detectBankCsvPreset(parsed[0]);
          setMapping(detected.mapping);
          setDetectedBankLabel(
            detected.confidence === 'bank'
              ? language === 'gu'
                ? detected.preset.labelGu
                : detected.preset.label
              : null
          );
        } else {
          setCsvRows(null);
          setCsvError(t('tx.errCsvInvalid'));
        }
      } catch {
        setCsvRows(null);
        setCsvError(t('tx.errCsvInvalid'));
      } finally {
        inputEl.value = '';
      }
    };
    reader.onerror = () => {
      setCsvRows(null);
      setCsvError(t('tx.errCsvInvalid'));
      inputEl.value = '';
    };
    reader.readAsText(file);
  };

  const confirmCsvImport = () => {
    if (!csvPreview) return;
    const toImport = skipDuplicates
      ? csvPreview.unique
      : [...csvPreview.unique, ...csvPreview.duplicates];
    importTransactions(toImport);
    setCsvRows(null);
    setCsvImportCount(
      t('tx.importedMsg', {
        count: toImport.length,
        dupNote:
          skipDuplicates && csvPreview.duplicates.length > 0
            ? t('tx.dupsSkippedNote', { dups: csvPreview.duplicates.length })
            : '',
      })
    );
  };

  const handleSavePreset = () => {
    if (!presetName.trim()) return;
    upsertCsvPreset({
      id: `preset-${Date.now()}`,
      name: presetName.trim(),
      ...mapping,
    });
    setPresetName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {hasReturnToOverview && (
            <button
              type="button"
              onClick={returnFromLedgerToOverview}
              className="wdw-btn-quiet mb-2 inline-flex min-h-[34px] items-center px-2 text-xs font-bold"
            >
              {(() => {
                const originView = ledgerLaunchFilter?.returnTo?.view;
                if (originView === 'review') {
                  return language === 'gu'
                    ? '← માસિક સમીક્ષા પર પાછા'
                    : '← Back to Monthly Review';
                }
                if (originView === 'budgets') {
                  return language === 'gu' ? '← બજેટ પર પાછા' : '← Back to Budgets';
                }
                if (originView === 'reports') {
                  return language === 'gu' ? '← રિપોર્ટ્સ પર પાછા' : '← Back to Reports';
                }
                if (originView === 'accounts') {
                  return language === 'gu' ? '← ખાતાઓ પર પાછા' : '← Back to Accounts';
                }
                return t('tx.backToOverview');
              })()}
            </button>
          )}
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#003527] sm:text-[34px] sm:leading-[40px] dark:text-[#f2f5f3]">
            {t('tx.title')}
          </h1>
          <p className="text-sm text-[#4a544f] dark:text-[#b7c4be]">
            {t('tx.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {roleCapabilities.canWriteLedger && (
            <label className="wdw-btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-semibold">
              <Upload className="h-3.5 w-3.5" />
              {t('tx.importCsv')}
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
            </label>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="wdw-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            {t('tx.exportCsv')}
          </button>
          {roleCapabilities.canWriteLedger && (
            <button
              type="button"
              onClick={() => openQuickAdd(null)}
              className="wdw-btn-primary inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2 text-xs font-bold shadow-xs"
            >
              <Plus className="h-4 w-4" />
              {t('tx.addEntry')}
            </button>
          )}
        </div>
      </div>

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
                    amount: formatMoney(
                      lastSaveNotice.amount,
                      lastSaveNotice.currency,
                      state.settings.privacyMode
                    ),
                    status:
                      lastSaveNotice.persistence === 'synced'
                        ? t('save.synced')
                        : t('save.onDevice'),
                  })
                : t('save.recordedLine', {
                    merchant: entityText(lastSaveNotice.merchant),
                    amount: formatMoney(
                      lastSaveNotice.amount,
                      lastSaveNotice.currency,
                      state.settings.privacyMode
                    ),
                    status:
                      lastSaveNotice.persistence === 'synced'
                        ? t('save.synced')
                        : t('save.onDevice'),
                  })}
            </span>
            {monthScope === 'selected' && lastSaveNotice.monthKey !== selectedMonth && (
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-[#78350F] dark:bg-[#121c19] dark:text-[#fde68a]">
                {t('save.addedToOtherMonth', { month: formatMonth(lastSaveNotice.monthKey) })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {monthScope === 'selected' && lastSaveNotice.monthKey !== selectedMonth && (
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

      {csvError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-[#ba1a1a]/30 bg-[#ffdad6] px-4 py-2.5 text-xs font-semibold text-[#93000a]"
        >
          {csvError}
        </div>
      )}

      {csvImportCount && (
        <div className="rounded-lg border border-[#10B981]/30 bg-[#b0f0d6]/30 px-4 py-2.5 text-xs font-semibold text-[#064E3B] dark:border-[#0F766E] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]">
          {csvImportCount}
        </div>
      )}

      {/* CSV Mapper */}
      {csvRows && (
        <div className="wdw-card-elevated rounded-2xl border border-[#0F766E]/25 bg-[#f2ede3] p-4 dark:border-[#0F766E]/40 dark:bg-[#15211e]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#003430] dark:text-[#9cf2e8]">
                {t('tx.mapCsvTitle', { count: csvRows.length - 1 })}
              </h2>
              {csvPreview && (
                <div className="space-y-1">
                  <p className="font-numeric text-xs text-[#0F766E] dark:text-[#6ac0b6]">
                    <strong>{csvPreview.unique.length}</strong> {t('tx.csvPreviewNew')} •{' '}
                    <strong className={csvPreview.duplicates.length > 0 ? 'text-[#D97706]' : ''}>
                      {csvPreview.duplicates.length}
                    </strong>{' '}
                    {t('tx.csvPreviewDups')}
                    {csvPreview.errors.length > 0 && (
                      <>
                        {' '}•{' '}
                        <strong className="text-[#b42318] dark:text-[#fda29b]">
                          {csvPreview.errors.length} {language === 'gu' ? 'ભૂલવાળી હરોળ' : 'invalid rows'}
                        </strong>
                      </>
                    )}
                  </p>
                  {csvPreview.errors.length > 0 && (
                    <ul
                      role="alert"
                      className="rounded-lg border border-[#b42318]/25 bg-[#fee4e2]/70 px-3 py-1.5 text-[11px] font-medium text-[#7a271a] dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200"
                    >
                      {csvPreview.errors.slice(0, 4).map((err) => (
                        <li key={err.rowNumber}>{err.reason}</li>
                      ))}
                      {csvPreview.errors.length > 4 && (
                        <li>+{csvPreview.errors.length - 4} more rows skipped</li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(state.settings.csvPresets ?? []).length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={t('tx.loadPresetPlaceholder')}
                    value={selectedPresetId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedPresetId(nextId);
                      const preset = (state.settings.csvPresets ?? []).find(
                        (p) => p.id === nextId
                      );
                      if (preset) {
                        setDetectedBankLabel(null);
                        setMapping({
                          dateCol: preset.dateCol,
                          merchantCol: preset.merchantCol,
                          amountCol: preset.amountCol,
                          typeCol: preset.typeCol,
                          categoryCol: preset.categoryCol,
                          noteCol: preset.noteCol,
                          debitCol: -1,
                          creditCol: -1,
                        });
                      }
                    }}
                    className="rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1 text-xs dark:border-[#2a3b35] dark:bg-[#121c19]"
                  >
                    <option value="">{t('tx.loadPresetPlaceholder')}</option>
                    {(state.settings.csvPresets ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {selectedPresetId && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteCsvPreset(selectedPresetId);
                        setSelectedPresetId('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#ba1a1a]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#ba1a1a] hover:bg-[#ffdad6]"
                      aria-label={t('tx.deletePreset')}
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('tx.deletePreset')}
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => setCsvRows(null)}
                className="text-xs font-semibold text-[#404944] hover:underline"
              >
                {t('layout.cancel')}
              </button>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#4a544f] dark:text-[#b7c4be]">
              {language === 'gu' ? 'ભારતીય બેંક પ્રીસેટ:' : 'Indian bank preset:'}
            </span>
            {INDIAN_BANK_CSV_PRESETS.map((bank) => (
              <button
                key={bank.id}
                type="button"
                onClick={() => {
                  setMapping(buildMappingForBankPreset(csvRows[0], bank));
                  setDetectedBankLabel(language === 'gu' ? bank.labelGu : bank.label);
                }}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  detectedBankLabel === (language === 'gu' ? bank.labelGu : bank.label)
                    ? 'border-[#003527] bg-[#003527] text-white dark:border-[#8fd3bb] dark:bg-[#064E3B]'
                    : 'border-[#cfc7b8] bg-white text-[#18201d] hover:bg-[#f7f4ee] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3]'
                }`}
              >
                {language === 'gu' ? bank.labelGu : bank.label}
              </button>
            ))}
            {detectedBankLabel && (
              <span className="ml-auto rounded-full bg-[#b0f0d6]/50 px-2.5 py-0.5 text-[11px] font-bold text-[#003527] dark:bg-[#064E3B]/60 dark:text-[#b0f0d6]">
                {language === 'gu' ? `ઓળખાયેલ: ${detectedBankLabel}` : `Detected: ${detectedBankLabel}`}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                [t('tx.colDate'), 'dateCol'],
                [t('tx.colMerchant'), 'merchantCol'],
                [t('tx.colAmount'), 'amountCol'],
                [language === 'gu' ? 'ઉપાડ / Debit કૉલમ' : 'Debit / Withdrawal', 'debitCol'],
                [language === 'gu' ? 'જમા / Credit કૉલમ' : 'Credit / Deposit', 'creditCol'],
                [t('tx.colType'), 'typeCol'],
                [t('tx.colCategory'), 'categoryCol'],
                [t('tx.colNote'), 'noteCol'],
              ] as const
            ).map(([label, key]) => (
              <div key={key}>
                <label className="mb-1 block text-[11px] font-semibold text-[#404944] dark:text-[#bfc9c3]">
                  {label}
                </label>
                <select
                  value={mapping[key] ?? -1}
                  onChange={(e) =>
                    setMapping((m) => ({ ...m, [key]: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#121c19]"
                >
                  <option value={-1}>{t('tx.none')}</option>
                  {csvRows[0].map((colName, idx) => (
                    <option key={idx} value={idx}>
                      {colName || t('tx.columnN', { n: idx + 1 })}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#18201d] dark:text-[#f2f5f3]">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="accent-[#064E3B]"
                />
                {t('tx.skipDuplicates')}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder={t('tx.presetPlaceholder')}
                  className="w-36 rounded-lg border border-[#cfc7b8] bg-white px-2 py-1 text-xs dark:border-[#2a3b35] dark:bg-[#121c19]"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="wdw-btn-secondary px-2.5 py-1 text-xs font-semibold"
                >
                  {t('tx.savePreset')}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={confirmCsvImport}
              className="wdw-btn-primary px-4 py-1.5 text-xs font-semibold"
            >
              {t('tx.confirmImport')}
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="wdw-card grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#5a635e]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('tx.searchPlaceholder')}
            className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white py-2 pr-3 pl-9 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          />
        </div>
        <div className="flex items-center gap-1 md:col-span-3">
          <select
            value={monthScope}
            onChange={(e) => setMonthScope(e.target.value as 'selected' | 'all')}
            className="min-h-[40px] flex-1 rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          >
            <option value="selected">{t('tx.selectedMonth')} ({formatMonth(selectedMonth)})</option>
            <option value="all">{t('tx.allTime')}</option>
          </select>
          {monthScope === 'selected' && (
            <div className="flex shrink-0 items-center rounded-lg border border-[#cfc7b8] bg-white dark:border-[#2a3b35] dark:bg-[#15211e]">
              <button
                type="button"
                aria-label={t('a11y.prevMonth')}
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                className="inline-flex min-h-[38px] min-w-[34px] items-center justify-center rounded-l-lg hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t('a11y.nextMonth')}
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                className="inline-flex min-h-[38px] min-w-[34px] items-center justify-center rounded-r-lg hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
        <div className="md:col-span-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          >
            <option value="all">{t('tx.allTypes')}</option>
            <option value="income">{t('tx.income')}</option>
            <option value="expense">{t('tx.expense')}</option>
            <option value="refund">{language === 'gu' ? 'રિફંડ' : 'Refund'}</option>
            <option value="transfer">{t('tx.transfer')}</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            aria-label={t('tx.thStatus')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
            className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          >
            <option value="all">{t('tx.statusAll')}</option>
            <option value="cleared">{t('tx.statusCleared')}</option>
            <option value="pending">{t('tx.statusPending')}</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          >
            <option value="all">{t('tx.allCategories')}</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {catName(c)}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
          >
            <option value="all">{t('tx.allAccounts')}</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {accName(a)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 md:col-span-9 md:justify-end">
          <span className="text-[11px] font-semibold text-[#404944] dark:text-[#bfc9c3]">{t('tx.sortLabel')}</span>
          {(
            [
              ['date', t('tx.sortDate')],
              ['amount', t('tx.sortAmount')],
              ['merchant', t('tx.sortMerchant')],
            ] as const
          ).map(([field, label]) => (
            <button
              key={field}
              type="button"
              onClick={() => handleSortClick(field)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                sortBy === field
                  ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-[#80bea6] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]'
                  : 'border-[#bfc9c3]/70 bg-[#f2ede3] text-[#404944] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
              }`}
            >
              <ArrowUpDown className="h-3 w-3" />
              {label} {sortBy === field ? (sortDir === 'desc' ? '↓' : '↑') : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Summary strip + bulk action */}
      <div className="wdw-surface-tier flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs">
        <div className="font-numeric flex flex-wrap items-center gap-4">
          <span className="font-semibold text-[#404944] dark:text-[#bfc9c3]">
            {t('tx.showingEntries', { count: filtered.length })}
          </span>
          <span className="font-bold text-[#10B981]">
            {t('tx.inPrefix')} {formatMoney(totals.income, state.settings.baseCurrency, state.settings.privacyMode)}
          </span>
          <span className="font-bold text-[#904d00] dark:text-[#fe932c]">
            {t('tx.outPrefix')} {formatMoney(totals.expense, state.settings.baseCurrency, state.settings.privacyMode)}
          </span>
          <span className="font-bold text-[#0F766E] dark:text-[#6ac0b6]">
            {t('tx.netPrefix')} {formatMoney(totals.net, state.settings.baseCurrency, state.settings.privacyMode)}
          </span>
          {filtered.length > PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setForceVirtualMode((prev) => !(prev ?? filtered.length > 250))}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                isVirtualized
                  ? 'border-[#064E3B] bg-[#b0f0d6]/55 text-[#003527] dark:bg-[#064E3B]/60 dark:text-[#b0f0d6]'
                  : 'border-[#cfc7b8] bg-white text-[#404944] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
              }`}
            >
              {isVirtualized
                ? language === 'gu'
                  ? '⚡ વર્ચ્યુઅલ સ્ટ્રીમ ચાલુ'
                  : '⚡ Virtualized Stream'
                : language === 'gu'
                  ? 'વર્ચ્યુઅલ સ્ટ્રીમ'
                  : 'Stream All'}
            </button>
          )}
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBulkClear}
              className="wdw-btn-primary inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t('tx.markClearedBulk', { count: selectedIds.length })}
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1 rounded-lg bg-[#ba1a1a] px-3 py-1 text-xs font-semibold text-white hover:bg-[#93000a]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('tx.deleteSelected', { count: selectedIds.length })}
            </button>
          </div>
        )}
      </div>

      {/* Ledger Table / Virtualized 10k+ Stream / Zero-Overflow Mobile Card List */}
      <div className="wdw-card overflow-hidden">
        {isVirtualized && filtered.length > 0 ? (
          <VirtualList
            items={filtered}
            itemHeight={isMobileViewport ? 116 : 62}
            viewportHeight={600}
            getKey={(tx) => tx.id}
            ariaLabel={t('tx.title')}
            renderItem={(tx) => {
              const cat = categoryById.get(tx.categoryId);
              const mem = memberById.get(tx.memberId);
              const acc = accountById.get(tx.accountId);
              const toAcc = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
              const checked = selectedIdSet.has(tx.id);
              return (
                <div className="flex h-full items-center justify-between gap-3 border-b border-[#e6dfd2] px-4 text-xs transition hover:bg-[#f2ede3]/60 dark:border-[#24342f] dark:hover:bg-[#1b2925]/50">
                  <div className="flex min-w-0 items-center gap-3">
                    {roleCapabilities.canWriteLedger && (
                      <button
                        type="button"
                        onClick={() => toggleSelect(tx.id)}
                        aria-label={t('tx.selectItem', { merchant: tx.merchant })}
                        className="shrink-0"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
                        ) : (
                          <Square className="h-4 w-4 text-[#5a635e]" />
                        )}
                      </button>
                    )}
                    <span className="font-numeric hidden w-24 shrink-0 text-[#404944] sm:inline dark:text-[#bfc9c3]">
                      {tx.date}
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#064E3B]/10 text-sm dark:bg-[#064E3B]/40">
                      {cat?.icon ?? '💳'}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#18201d] dark:text-white">
                        {entityText(tx.merchant)}
                      </div>
                      <div className="truncate text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                        {tx.type === 'transfer' ? t('tx.transferBadge') : catName(cat)} · {accName(acc)}
                        {toAcc ? ` → ${accName(toAcc)}` : ''} · {memName(mem)}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-numeric text-sm font-bold ${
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
                          : ''}
                      {formatMoney(tx.amount, tx.currency, state.settings.privacyMode)}
                    </span>
                    {roleCapabilities.canWriteLedger && (
                      <>
                        <button
                          type="button"
                          onClick={() => openQuickAdd(tx)}
                          className="rounded-lg p-1.5 text-[#404944] hover:bg-[#f2ede3] hover:text-[#064E3B] dark:hover:bg-[#1b2925]"
                          aria-label={t('tx.editItem', { merchant: tx.merchant })}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTransactions([tx.id])}
                          className="rounded-lg p-1.5 text-[#404944] hover:bg-[#ffdad6]/50 hover:text-[#ba1a1a] dark:hover:bg-[#1b2925]"
                          aria-label={t('tx.deleteItem', { merchant: tx.merchant })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            }}
          />
        ) : isMobileViewport ? (
          <div className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
            {paginatedRows.length === 0 ? (
              <div className="space-y-3 px-4 py-10 text-center text-sm text-[#404944] dark:text-[#bfc9c3]">
                <p>{t('tx.emptyTable')}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="wdw-btn-secondary inline-flex min-h-[38px] items-center px-3.5 text-xs font-semibold"
                  >
                    {t('tx.clearFilters')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickAdd(null)}
                    className="wdw-btn-primary inline-flex min-h-[38px] items-center gap-1 px-3.5 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('tx.addEntry')}</span>
                  </button>
                </div>
              </div>
            ) : (
              paginatedRows.map((tx) => {
                const cat = categoryById.get(tx.categoryId);
                const mem = memberById.get(tx.memberId);
                const acc = accountById.get(tx.accountId);
                const toAcc = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
                const checked = selectedIdSet.has(tx.id);
                return (
                  <div key={tx.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {roleCapabilities.canWriteLedger && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(tx.id)}
                            aria-label={t('tx.selectItem', { merchant: tx.merchant })}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
                            ) : (
                              <Square className="h-4 w-4 text-[#5a635e]" />
                            )}
                          </button>
                        )}
                        <div className="min-w-0 pt-1">
                          <div className="truncate text-sm font-semibold text-[#18201d] dark:text-white">
                            {entityText(tx.merchant)}
                          </div>
                          <div className="font-numeric mt-0.5 text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                            {tx.date} · {accName(acc)}{toAcc ? ` → ${accName(toAcc)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`font-numeric shrink-0 pt-1 text-right text-sm font-bold ${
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
                          : ''}
                        {formatMoney(tx.amount, tx.currency, state.settings.privacyMode)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#064E3B]/8 px-2.5 py-1 font-medium text-[#064E3B] dark:bg-[#064E3B]/45 dark:text-[#b0f0d6]">
                          {cat?.icon ?? '💳'} {tx.type === 'transfer' ? t('tx.transferBadge') : catName(cat)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#404944] dark:text-[#bfc9c3]">
                          <MemberRoleAvatar
                            avatar={mem?.avatar}
                            role={mem?.role}
                            name={memName(mem)}
                            size="xs"
                          />
                          <span>{memName(mem)}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {tx.receiptId && (
                          <button
                            type="button"
                            onClick={() => openReceiptPreview(tx.id)}
                            aria-label={`${t('tx.receiptBadge')}: ${entityText(tx.merchant)}`}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#b0f0d6]/50 px-2.5 text-[11px] font-semibold text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            <span>{t('tx.receiptBadge')}</span>
                          </button>
                        )}
                        {roleCapabilities.canWriteLedger ? (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleTransactionStatus(tx.id)}
                              aria-label={t('tx.toggleStatusAria', { merchant: tx.merchant })}
                              className={`inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition ${
                                tx.status === 'cleared'
                                  ? 'bg-[#b0f0d6]/50 text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]'
                                  : 'bg-[#FEF3C7] text-[#904d00]'
                              }`}
                            >
                              {tx.status === 'cleared' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                              {txStatusLabel(tx.status)}
                            </button>
                            <button
                              type="button"
                              onClick={() => openQuickAdd(tx)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#404944] hover:bg-[#f2ede3] hover:text-[#064E3B] dark:hover:bg-[#1b2925]"
                              aria-label={t('tx.editItem', { merchant: tx.merchant })}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTransactions([tx.id])}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#404944] hover:bg-[#ffdad6]/50 hover:text-[#ba1a1a] dark:hover:bg-[#1b2925]"
                              aria-label={t('tx.deleteItem', { merchant: tx.merchant })}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <span
                            className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold ${
                              tx.status === 'cleared'
                                ? 'bg-[#b0f0d6]/50 text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]'
                                : 'bg-[#FEF3C7] text-[#904d00]'
                            }`}
                          >
                            {tx.status === 'cleared' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            {txStatusLabel(tx.status)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="label-caps border-b border-[#e6dfd2] bg-[#f2ede3] text-[#404944] dark:border-[#24342f] dark:bg-[#15211e] dark:text-[#bfc9c3]">
              <tr>
                {roleCapabilities.canWriteLedger && (
                  <th className="w-8 px-2 py-3 xl:px-3">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      aria-label={t('tx.selectAll')}
                    >
                      {selectedIds.length === filtered.length && filtered.length > 0 ? (
                        <CheckSquare className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </th>
                )}
                <th className="px-2 py-3 xl:px-3">{t('tx.thDate')}</th>
                <th className="px-2 py-3 xl:px-3">{t('tx.thMerchant')}</th>
                <th className="px-2 py-3 xl:px-3">{t('tx.thCategory')}</th>
                <th className="px-2 py-3 xl:px-3">{t('tx.thMember')}</th>
                <th className="px-2 py-3 xl:px-3">{t('tx.thAccount')}</th>
                <th className="px-2 py-3 xl:px-3">{t('tx.thStatus')}</th>
                <th className="px-2 py-3 text-right xl:px-3">{t('tx.thAmount')}</th>
                {roleCapabilities.canWriteLedger && (
                  <th className="px-2 py-3 text-right xl:px-3">{t('tx.thActions')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6dfd2] dark:divide-[#24342f]">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-[#404944] dark:text-[#bfc9c3]">
                    <div className="space-y-3">
                      <p>{t('tx.emptyTable')}</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="wdw-btn-secondary inline-flex min-h-[38px] items-center px-3.5 text-xs font-semibold"
                        >
                          {t('tx.clearFilters')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickAdd(null)}
                          className="wdw-btn-primary inline-flex min-h-[38px] items-center gap-1 px-3.5 text-xs font-semibold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t('tx.addEntry')}</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((tx) => {
                  const cat = categoryById.get(tx.categoryId);
                  const mem = memberById.get(tx.memberId);
                  const acc = accountById.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
                  const checked = selectedIdSet.has(tx.id);

                  return (
                    <tr
                      key={tx.id}
                      className="transition hover:bg-[#f2ede3]/60 dark:hover:bg-[#1b2925]/50"
                    >
                      {roleCapabilities.canWriteLedger && (
                        <td className="px-2 py-3 xl:px-3">
                          <button
                            type="button"
                            onClick={() => toggleSelect(tx.id)}
                            aria-label={t('tx.selectItem', { merchant: tx.merchant })}
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4 text-[#064E3B] dark:text-[#b0f0d6]" />
                            ) : (
                              <Square className="h-4 w-4 text-[#5a635e]" />
                            )}
                          </button>
                        </td>
                      )}
                      <td className="font-numeric whitespace-nowrap px-2 py-3 font-medium text-[#404944] xl:px-3 dark:text-[#bfc9c3]">
                        {tx.date}
                      </td>
                      <td className="max-w-[180px] px-2 py-3 xl:max-w-[230px] xl:px-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm ${
                              tx.type === 'income'
                                ? 'bg-[#064E3B]/10 dark:bg-[#064E3B]/40'
                                : 'bg-[#FEF3C7] dark:bg-[#904d00]/35'
                            }`}
                          >
                            {cat?.icon ?? '💳'}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#18201d] dark:text-white">
                              {entityText(tx.merchant)}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 text-[11px] text-[#404944] dark:text-[#bfc9c3]">
                              {tx.note && <span className="max-w-[160px] truncate">{tx.note}</span>}
                              {tx.categorySplits && tx.categorySplits.length > 0 && (
                                <span className="rounded-full bg-[#0F766E]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E] dark:text-[#6ac0b6]">
                                  {t('tx.splitBadge', { count: tx.categorySplits.length })}
                                </span>
                              )}
                              {tx.memberSplits && tx.memberSplits.length > 0 && (
                                <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#904d00]">
                                  {t('tx.sharedBadge')}
                                </span>
                              )}
                              {tx.receiptId && (
                                <button
                                  type="button"
                                  onClick={() => openReceiptPreview(tx.id)}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[#b0f0d6]/50 px-1.5 py-0.5 text-[10px] font-semibold text-[#064E3B] hover:bg-[#b0f0d6]"
                                >
                                  <FileImage className="h-2.5 w-2.5" />
                                  {t('tx.receiptBadge')}
                                </button>
                              )}
                              {tx.tags.slice(0, 2).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full bg-[#f2ede3] px-1.5 py-0.5 text-[10px] dark:bg-[#1b2925]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3 xl:px-3">
                        {tx.type === 'transfer' ? (
                          <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 font-medium text-[#0F766E] dark:text-[#6ac0b6]">
                            {t('tx.transferBadge')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#064E3B]/8 px-2 py-0.5 text-[11px] font-medium text-[#064E3B] dark:bg-[#064E3B]/45 dark:text-[#b0f0d6]">
                            {catName(cat)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 xl:px-3">
                        <span className="inline-flex items-center gap-1.5">
                          <MemberRoleAvatar
                            avatar={mem?.avatar}
                            role={mem?.role}
                            name={memName(mem)}
                            size="xs"
                          />
                          <span>{memName(mem)}</span>
                        </span>
                      </td>
                      <td
                        className="max-w-[130px] truncate px-2 py-3 text-[#404944] xl:max-w-[170px] xl:px-3 dark:text-[#bfc9c3]"
                        title={`${accName(acc)}${toAcc ? ` → ${accName(toAcc)}` : ''}`}
                      >
                        {accName(acc)}
                        {toAcc ? ` → ${accName(toAcc)}` : ''}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 xl:px-3">
                        {roleCapabilities.canWriteLedger ? (
                          <button
                            type="button"
                            onClick={() => toggleTransactionStatus(tx.id)}
                            aria-label={t('tx.toggleStatusAria', { merchant: tx.merchant })}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                              tx.status === 'cleared'
                                ? 'bg-[#b0f0d6]/50 text-[#064E3B] hover:bg-[#b0f0d6] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]'
                                : 'bg-[#FEF3C7] text-[#904d00] hover:bg-[#fde68a]'
                            }`}
                          >
                            {tx.status === 'cleared' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {txStatusLabel(tx.status)}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              tx.status === 'cleared'
                                ? 'bg-[#b0f0d6]/50 text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]'
                                : 'bg-[#FEF3C7] text-[#904d00]'
                            }`}
                          >
                            {tx.status === 'cleared' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {txStatusLabel(tx.status)}
                          </span>
                        )}
                      </td>
                      <td
                        className={`font-numeric whitespace-nowrap px-2 py-3 text-right text-sm font-semibold xl:px-3 ${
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
                          : ''}
                        {formatMoney(tx.amount, tx.currency, state.settings.privacyMode)}
                      </td>
                      {roleCapabilities.canWriteLedger && (
                        <td className="whitespace-nowrap px-2 py-3 text-right xl:px-3">
                          <button
                            type="button"
                            onClick={() => openQuickAdd(tx)}
                            className="mr-1 rounded-lg p-1.5 text-[#404944] hover:bg-[#f2ede3] hover:text-[#064E3B] dark:hover:bg-[#1b2925]"
                            aria-label={t('tx.editItem', { merchant: tx.merchant })}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTransactions([tx.id])}
                            className="rounded-lg p-1.5 text-[#404944] hover:bg-[#ffdad6]/50 hover:text-[#ba1a1a] dark:hover:bg-[#1b2925]"
                            aria-label={t('tx.deleteItem', { merchant: tx.merchant })}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}

        {!isVirtualized && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#e6dfd2] px-4 py-3 text-xs dark:border-[#24342f]">
            <span className="font-numeric text-[#404944] dark:text-[#bfc9c3]">
              {t('tx.pageInfo', { page: safePage, total: totalPages, count: filtered.length })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#cfc7b8] px-3 py-1 font-semibold text-[#18201d] hover:bg-[#f2ede3] disabled:opacity-40 dark:border-[#2a3b35] dark:text-[#f2f5f3]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {t('tx.prevPage')}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#cfc7b8] px-3 py-1 font-semibold text-[#18201d] hover:bg-[#f2ede3] disabled:opacity-40 dark:border-[#2a3b35] dark:text-[#f2f5f3]"
              >
                {t('tx.nextPage')}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
