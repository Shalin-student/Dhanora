import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MessageSquareText, Plus, Split, Trash2, Upload, Users, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { useModalA11y } from '../hooks/useModalA11y';
import type {
  CategorySplit,
  CurrencyCode,
  MemberSplit,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { CURRENCY_META } from '../utils/currency';
import { matchMerchantRule } from '../utils/automation';
import { allocateMinorUnitsEvenly, fromMinorUnits, todayISO, toMinorUnits } from '../utils/calculations';
import { formatBytes, processReceiptFile } from '../utils/image';
import { formatIndianScaleHint, parseAmountShorthand } from '../utils/amount';
import { filterAccountsForActor } from '../utils/permissions';
import { parseIndianFinanceSms } from '../utils/smsParser';
import { useI18n } from '../i18n/useI18n';

function offsetDaysISO(deltaDays: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lastMonthISO(): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), 28));
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const QuickAddModal: React.FC = () => {
  const {
    state,
    activeProfile,
    roleCapabilities,
    isQuickAddOpen,
    closeQuickAdd,
    editingTransaction,
    addTransaction,
    updateTransaction,
  } = useFinance();
  const { language, t, catName, accName, memName, txTypeLabel, txStatusLabel } = useI18n();

  const availableAccounts = useMemo(
    () => filterAccountsForActor(state.accounts, activeProfile),
    [state.accounts, activeProfile]
  );
  const availableMembers = roleCapabilities.isDependent ? [activeProfile] : state.members;

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(state.settings.baseCurrency);
  const [date, setDate] = useState(todayISO());
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [refundOfTxId, setRefundOfTxId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('cleared');
  const [tagsText, setTagsText] = useState('');
  const [note, setNote] = useState('');
  const [receiptName, setReceiptName] = useState<string | undefined>();
  const [receiptSizeBytes, setReceiptSizeBytes] = useState<number | undefined>();
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>();

  // Progressive disclosure toggles
  const [showAccountEditor, setShowAccountEditor] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showSmsPaste, setShowSmsPaste] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsStatus, setSmsStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Advanced split toggles
  const [enableCategorySplit, setEnableCategorySplit] = useState(false);
  const [categorySplits, setCategorySplits] = useState<CategorySplit[]>([]);
  const [enableMemberSplit, setEnableMemberSplit] = useState(false);
  const [memberSplits, setMemberSplits] = useState<MemberSplit[]>([]);
  const [matchedRulePattern, setMatchedRulePattern] = useState<string | null>(null);
  const [categoryManuallyChosen, setCategoryManuallyChosen] = useState(false);

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    amount?: string;
    merchant?: string;
    date?: string;
  }>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const clientAttemptIdRef = useRef('');
  const amountInputRef = useRef<HTMLInputElement>(null);
  const merchantInputRef = useRef<HTMLInputElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const modalRef = useModalA11y(isQuickAddOpen, closeQuickAdd);

  useEffect(() => {
    if (!isQuickAddOpen) return;
    setError('');
    setFieldErrors({});
    setSaveFailed(false);
    setSubmitting(false);
    submittingRef.current = false;
    clientAttemptIdRef.current = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMatchedRulePattern(null);
    setCategoryManuallyChosen(Boolean(editingTransaction));
    setShowAccountEditor(false);
    setShowSmsPaste(false);
    setSmsText('');
    setSmsStatus(null);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(String(editingTransaction.amount));
      setCurrency(editingTransaction.currency);
      setDate(editingTransaction.date);
      setMerchant(editingTransaction.merchant);
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId ?? state.accounts[1]?.id ?? '');
      setRefundOfTxId(editingTransaction.refundOfTxId ?? '');
      setMemberId(editingTransaction.memberId);
      setStatus(editingTransaction.status);
      setTagsText(editingTransaction.tags.join(', '));
      setNote(editingTransaction.note);
      setReceiptName(editingTransaction.receiptName);
      setReceiptSizeBytes(editingTransaction.receiptSizeBytes);
      setReceiptDataUrl(editingTransaction.receiptDataUrl);
      const hasSplits = Boolean(
        editingTransaction.categorySplits?.length || editingTransaction.memberSplits?.length
      );
      setEnableCategorySplit(Boolean(editingTransaction.categorySplits?.length));
      setCategorySplits(editingTransaction.categorySplits ?? []);
      setEnableMemberSplit(Boolean(editingTransaction.memberSplits?.length));
      setMemberSplits(editingTransaction.memberSplits ?? []);
      setShowMoreOptions(
        Boolean(
          editingTransaction.note ||
            editingTransaction.receiptName ||
            editingTransaction.receiptId ||
            editingTransaction.tags.length > 0 ||
            editingTransaction.status === 'pending' ||
            hasSplits
        )
      );
    } else {
      const defaultExpenseCat = state.categories.find((c) => c.type === 'expense')?.id ?? '';
      setType('expense');
      setAmount('');
      setCurrency(state.settings.baseCurrency);
      setDate(todayISO());
      setMerchant('');
      setCategoryId(defaultExpenseCat);
      setAccountId(availableAccounts[0]?.id ?? state.accounts[0]?.id ?? '');
      setToAccountId(availableAccounts[1]?.id ?? availableAccounts[0]?.id ?? '');
      setRefundOfTxId('');
      setMemberId(roleCapabilities.isDependent ? activeProfile.id : state.members[0]?.id ?? '');
      setStatus('cleared');
      setTagsText('');
      setNote('');
      setReceiptName(undefined);
      setReceiptSizeBytes(undefined);
      setReceiptDataUrl(undefined);
      setEnableCategorySplit(false);
      setCategorySplits([]);
      setEnableMemberSplit(false);
      setMemberSplits([]);
      setShowMoreOptions(false);
    }
  }, [
    isQuickAddOpen,
    editingTransaction,
    state.accounts,
    state.categories,
    state.members,
    state.settings.baseCurrency,
    activeProfile.id,
    availableAccounts,
    roleCapabilities.isDependent,
  ]);

  const handleApplySms = () => {
    const parsed = parseIndianFinanceSms(smsText);
    if (!parsed) {
      setSmsStatus({
        kind: 'err',
        text:
          language === 'gu'
            ? 'SMS માંથી રકમ ઓળખી શકાઈ નથી. દા.ત. "Rs. 480 debited to Zomato via UPI" પેસ્ટ કરો.'
            : 'Could not detect an amount in that SMS. Try pasting an alert like "Rs. 480 debited to Zomato via UPI".',
      });
      return;
    }

    setType(parsed.type);
    setAmount(String(parsed.amount));
    setCurrency(parsed.currency);
    setMerchant(parsed.merchant);
    if (parsed.date) setDate(parsed.date);
    if (parsed.reference) {
      setNote((prev) =>
        prev ? prev : `Ref: ${parsed.reference}`
      );
    }

    // Auto-select matching category via merchant rules or default for parsed.type
    const matchedRule = matchMerchantRule(parsed.merchant, state.rules ?? []);
    if (matchedRule) {
      setCategoryId(matchedRule.categoryId);
      setMatchedRulePattern(matchedRule.pattern);
      if (matchedRule.memberId && !roleCapabilities.isDependent) {
        setMemberId(matchedRule.memberId);
      }
    } else {
      const firstCat = state.categories.find((c) => c.type === parsed.type);
      if (firstCat) setCategoryId(firstCat.id);
    }

    // Match account by last 4 digits if present in account name/institution
    if (parsed.accountLast4) {
      const matchedAcc = availableAccounts.find((a) =>
        `${a.name} ${a.institution ?? ''}`.includes(parsed.accountLast4!)
      );
      if (matchedAcc) setAccountId(matchedAcc.id);
    }

    setFieldErrors({});
    setError('');
    setShowSmsPaste(false);
    setSmsStatus({
      kind: 'ok',
      text:
        language === 'gu'
          ? `SMS માંથી ભરાયું: ${parsed.merchant} (${CURRENCY_META[parsed.currency]?.symbol ?? '₹'}${parsed.amount})`
          : `Filled from SMS: ${parsed.merchant} (${CURRENCY_META[parsed.currency]?.symbol ?? '₹'}${parsed.amount})`,
    });
  };

  if (!isQuickAddOpen) return null;

  const filteredCategories = state.categories.filter((c) =>
    type === 'income' ? c.type === 'income' : c.type === 'expense'
  );
  const activeAccount =
    availableAccounts.find((a) => a.id === accountId) ??
    state.accounts.find((a) => a.id === accountId);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const matching = state.categories.filter((c) =>
      nextType === 'income' ? c.type === 'income' : c.type === 'expense'
    );
    if (matching.length > 0) {
      setCategoryId(matching[0].id);
    }
    if (nextType !== 'refund') {
      setRefundOfTxId('');
    }
    if (nextType !== 'expense') {
      setEnableCategorySplit(false);
      setEnableMemberSplit(false);
    }
  };

  const handleEqualMemberSplit = () => {
    const parsedNum = parseAmountShorthand(amount);
    const num = Number.isFinite(parsedNum) ? parsedNum : 0;
    const activeMembers = state.members.filter((m) => m.role !== 'shared');
    if (activeMembers.length === 0 || num <= 0) return;
    const sharesMinor = allocateMinorUnitsEvenly(toMinorUnits(num), activeMembers.length);
    setEnableMemberSplit(true);
    setMemberSplits(
      activeMembers.map((m, idx) => ({
        memberId: m.id,
        amount: fromMinorUnits(sharesMinor[idx] ?? 0),
        settled: m.id === memberId,
      }))
    );
  };

  const handleAddCategorySplitRow = () => {
    const fallbackCat = filteredCategories[0]?.id ?? categoryId;
    setCategorySplits((prev) => [...prev, { categoryId: fallbackCat, amount: 0, note: '' }]);
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError('');
      const processed = await processReceiptFile(file);
      setReceiptName(processed.fileName);
      setReceiptSizeBytes(processed.sizeBytes);
      setReceiptDataUrl(processed.dataUrl);
    } catch {
      setError(t('qa.errReceipt'));
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const nextFieldErrors: { amount?: string; merchant?: string; date?: string } = {};
    const numericAmount = parseAmountShorthand(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      nextFieldErrors.amount = t('qa.errAmount');
    }
    if (!merchant.trim()) {
      nextFieldErrors.merchant = t('qa.errMerchant');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      nextFieldErrors.date = t('qa.errDate');
    }

    if (nextFieldErrors.amount || nextFieldErrors.merchant || nextFieldErrors.date) {
      setFieldErrors(nextFieldErrors);
      setError(
        nextFieldErrors.amount ?? nextFieldErrors.merchant ?? nextFieldErrors.date ?? ''
      );
      if (nextFieldErrors.amount) amountInputRef.current?.focus();
      else if (nextFieldErrors.date) dateInputRef.current?.focus();
      else merchantInputRef.current?.focus();
      return;
    }

    if (type === 'transfer' && accountId === toAccountId) {
      setError(t('qa.errTransferSame'));
      setShowAccountEditor(true);
      return;
    }

    if (enableCategorySplit && categorySplits.length > 0) {
      const splitTotalMinor = categorySplits.reduce((s, sp) => s + toMinorUnits(sp.amount), 0);
      const totalMinor = toMinorUnits(numericAmount);
      if (splitTotalMinor !== totalMinor) {
        setShowMoreOptions(true);
        setError(
          t('qa.errSplitTotal', {
            splitTotal: fromMinorUnits(splitTotalMinor).toFixed(2),
            total: fromMinorUnits(totalMinor).toFixed(2),
          })
        );
        return;
      }
    }

    setError('');
    setFieldErrors({});
    setSaveFailed(false);
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const payload = {
        type,
        amount: numericAmount,
        currency,
        date,
        merchant: merchant.trim(),
        categoryId:
          type === 'transfer'
            ? state.categories.find((c) => c.bucket === 'savings')?.id ?? categoryId
            : categoryId,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        refundOfTxId: type === 'refund' && refundOfTxId ? refundOfTxId : undefined,
        memberId,
        categorySplits: enableCategorySplit && categorySplits.length > 0 ? categorySplits : undefined,
        memberSplits: enableMemberSplit && memberSplits.length > 0 ? memberSplits : undefined,
        tags: tagsText
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        note: note.trim(),
        status,
        receiptName,
        receiptSizeBytes,
        receiptDataUrl,
        clientRequestId: clientAttemptIdRef.current,
      };

      const res = editingTransaction
        ? await updateTransaction(editingTransaction.id, payload)
        : await addTransaction(payload);

      if (!res.ok) {
        setSaveFailed(true);
        setError(res.error ?? t('qa.errStorageSave'));
        return;
      }

      closeQuickAdd();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#18201d]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div
        ref={modalRef}
        className="wdw-ledger-sheet wdw-ledger-ruled wdw-panel-reveal max-h-[92vh] w-full max-w-xl overflow-y-auto p-5 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#18201d]/10 pb-3 dark:border-[#2a3b35]">
          <div>
            <h2 id="quick-add-title" className="font-editorial text-xl font-semibold text-[#003527] dark:text-[#f2f5f3]">
              {editingTransaction ? t('qa.editTitle') : t('qa.newTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-[#4a544f] dark:text-[#b7c4be]">
              {t('qa.tipPrefix')}{' '}
              <kbd className="font-numeric rounded border border-[#d7cfc2] bg-[#f2ede3] px-1.5 py-0.5 text-[11px] font-semibold text-[#18201d] dark:border-[#2a3b35] dark:bg-[#1b2925] dark:text-[#f2f5f3]">
                N
              </kbd>{' '}
              {t('qa.tipSuffix')}
            </p>
          </div>
          <button
            type="button"
            onClick={closeQuickAdd}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#4a544f] hover:bg-[#f2ede3] dark:text-[#b7c4be] dark:hover:bg-[#1b2925]"
            aria-label={t('a11y.closeModal')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Type Tabs */}
        <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl border border-[#d7cfc2]/80 bg-[#f2ede3] p-1 dark:border-[#2a3b35] dark:bg-[#1b2925]">
          {(['expense', 'income', 'transfer', 'refund'] as TransactionType[]).map((txT) => {
            const active = type === txT;
            return (
              <button
                key={txT}
                type="button"
                aria-pressed={active}
                onClick={() => handleTypeChange(txT)}
                className={`min-h-[40px] rounded-lg px-1 py-1.5 text-xs font-semibold capitalize transition sm:text-sm ${
                  active
                    ? txT === 'income'
                      ? 'bg-[#003527] text-white shadow-xs'
                      : txT === 'expense'
                      ? 'bg-[#904d00] text-white shadow-xs'
                      : txT === 'refund'
                      ? 'bg-[#059669] text-white shadow-xs'
                      : 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-[#4a544f] hover:text-[#18201d] dark:text-[#b7c4be] dark:hover:text-white'
                }`}
              >
                {txTypeLabel(txT)}
              </button>
            );
          })}
        </div>

        {type === 'refund' && (
          <div className="mb-3 rounded-xl border border-[#059669]/25 bg-[#b0f0d6]/25 p-3 text-xs dark:border-[#059669]/40 dark:bg-[#064E3B]/25">
            <label className="mb-1 block font-semibold text-[#003527] dark:text-[#b0f0d6]">
              {language === 'gu'
                ? 'મૂળ ખર્ચ સાથે જોડો (વૈકલ્પિક)'
                : 'Link to original purchase (optional)'}
            </label>
            <select
              value={refundOfTxId}
              onChange={(e) => {
                const origId = e.target.value;
                setRefundOfTxId(origId);
                const orig = state.transactions.find((item) => item.id === origId);
                if (orig) {
                  setCategoryId(orig.categoryId);
                  setAccountId(orig.accountId);
                  if (!merchant.trim()) {
                    setMerchant(`${orig.merchant} Refund`);
                  }
                }
              }}
              className="min-h-[38px] w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
            >
              <option value="">
                {language === 'gu' ? 'કોઈ સીધું જોડાણ નથી (સામાન્ય રિફંડ)' : 'Standalone purchase refund'}
              </option>
              {state.transactions
                .filter((item) => item.type === 'expense')
                .slice(0, 20)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.date} · {item.merchant} ({CURRENCY_META[item.currency]?.symbol ?? ''}
                    {item.amount})
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Optional Local UPI / Bank SMS Quick-Paste */}
        {!editingTransaction && (
          <div className="mb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={showSmsPaste}
                onClick={() => setShowSmsPaste((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d7cfc2] bg-[#f7f4ee] px-2.5 py-1.5 text-[11px] font-semibold text-[#003527] transition hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#b0f0d6] dark:hover:bg-[#1b2925]"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-[#d97706]" aria-hidden="true" />
                <span>
                  {language === 'gu' ? 'UPI / બેંક SMS માંથી ઝડપી ભરો' : 'Paste UPI / Bank SMS'}
                </span>
              </button>
              {smsStatus && (
                <span
                  role="status"
                  className={`text-[11px] font-semibold ${
                    smsStatus.kind === 'ok'
                      ? 'text-[#003527] dark:text-[#b0f0d6]'
                      : 'text-[#ba1a1a] dark:text-[#fda29b]'
                  }`}
                >
                  {smsStatus.text}
                </span>
              )}
            </div>

            {showSmsPaste && (
              <div className="mt-2 space-y-2 rounded-xl border border-[#d7cfc2] bg-[#f7f4ee] p-3 dark:border-[#2a3b35] dark:bg-[#15211e]">
                <label className="block text-[11px] font-semibold text-[#4a544f] dark:text-[#b7c4be]">
                  {language === 'gu'
                    ? 'બેંક અથવા UPI સંદેશ અહીં પેસ્ટ કરો (100% ઉપકરણ પર જ પ્રોસેસ થાય છે)'
                    : 'Paste bank or UPI alert here (parsed 100% locally on your device)'}
                </label>
                <textarea
                  rows={2}
                  value={smsText}
                  onChange={(e) => {
                    setSmsText(e.target.value);
                    if (smsStatus) setSmsStatus(null);
                  }}
                  placeholder={
                    language === 'gu'
                      ? 'દા.ત. Rs. 480.00 debited from A/c XX4821 on 04-12-26 to Zomato via UPI Ref 634128901'
                      : 'e.g. Rs. 480.00 debited from A/c XX4821 on 04-12-26 to Zomato via UPI Ref 634128901'
                  }
                  className="w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSmsPaste(false)}
                    className="wdw-btn-quiet px-2.5 py-1 text-xs font-semibold"
                  >
                    {t('layout.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={handleApplySms}
                    className="wdw-btn-primary px-3 py-1 text-xs font-semibold"
                  >
                    {language === 'gu' ? 'SMS માંથી ભરો' : 'Fill from SMS'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-4 rounded-lg border border-[#ba1a1a]/30 bg-[#ffdad6] px-3 py-2 text-xs font-semibold text-[#93000a]"
          >
            {error}
          </div>
        )}

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Core Fast Fields Above Fold: Amount + Category + Date + Merchant */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="qa-amount-input"
                className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
              >
                {t('qa.amount')}
              </label>
              <div className="relative">
                <span className="font-numeric pointer-events-none absolute top-2.5 left-3.5 text-base font-semibold text-[#64748B]">
                  {CURRENCY_META[currency]?.symbol ?? '₹'}
                </span>
                <input
                  id="qa-amount-input"
                  ref={amountInputRef}
                  type="text"
                  inputMode="decimal"
                  required
                  aria-invalid={Boolean(fieldErrors.amount)}
                  aria-describedby={fieldErrors.amount ? 'qa-amount-err' : undefined}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (fieldErrors.amount) setFieldErrors((p) => ({ ...p, amount: undefined }));
                  }}
                  placeholder="0.00"
                  className={`font-numeric min-h-[44px] w-full rounded-lg border bg-white py-2 pr-3 pl-9 text-lg font-bold text-[#18201d] dark:bg-[#15211e] dark:text-white ${
                    fieldErrors.amount
                      ? 'border-[#b42318]'
                      : 'border-[#cfc7b8] dark:border-[#2a3b35]'
                  }`}
                />
              </div>
              {fieldErrors.amount && (
                <p id="qa-amount-err" className="mt-1 text-[11px] font-semibold text-[#ba1a1a]">
                  {fieldErrors.amount}
                </p>
              )}
              {!fieldErrors.amount && formatIndianScaleHint(parseAmountShorthand(amount), language) && (
                <p className="font-numeric mt-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#6ac0b6]">
                  ≈ {formatIndianScaleHint(parseAmountShorthand(amount), language)}
                </p>
              )}
            </div>

            {type === 'transfer' ? (
              <div>
                <label
                  htmlFor="qa-to-account-select"
                  className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
                >
                  {t('qa.toAccount')}
                </label>
                <select
                  id="qa-to-account-select"
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-sm text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                >
                  {availableAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {accName(a)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="qa-category-select"
                  className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
                >
                  {t('qa.category')}
                </label>
                <select
                  id="qa-category-select"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setCategoryManuallyChosen(true);
                    setMatchedRulePattern(null);
                  }}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-sm text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                >
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {catName(c)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="qa-date-input"
                className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
              >
                {t('qa.date')}
              </label>
              <input
                id="qa-date-input"
                ref={dateInputRef}
                type="date"
                required
                aria-invalid={Boolean(fieldErrors.date)}
                aria-describedby={fieldErrors.date ? 'qa-date-err' : undefined}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (fieldErrors.date) setFieldErrors((p) => ({ ...p, date: undefined }));
                }}
                className={`font-numeric min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#18201d] dark:bg-[#15211e] dark:text-white ${
                  fieldErrors.date
                    ? 'border-[#ba1a1a]'
                    : 'border-[#cfc7b8] dark:border-[#2a3b35]'
                }`}
              />
              {fieldErrors.date && (
                <p id="qa-date-err" className="mt-1 text-[11px] font-semibold text-[#ba1a1a]">
                  {fieldErrors.date}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { label: t('qa.dateToday'), value: todayISO() },
                  { label: t('qa.dateYesterday'), value: offsetDaysISO(-1) },
                  { label: t('qa.dateLastMonth'), value: lastMonthISO() },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setDate(chip.value)}
                    className={`min-h-[28px] rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                      date === chip.value
                        ? 'wdw-marigold-active'
                        : 'border-[#cfc7b8] bg-white text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#bfc9c3]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="qa-merchant-input"
                className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]"
              >
                {type === 'income'
                  ? t('qa.sourceLabel')
                  : type === 'transfer'
                  ? t('qa.transferLabel')
                  : t('qa.merchantLabel')}
              </label>
              <input
                id="qa-merchant-input"
                ref={merchantInputRef}
                type="text"
                required
                aria-invalid={Boolean(fieldErrors.merchant)}
                aria-describedby={fieldErrors.merchant ? 'qa-merchant-err' : undefined}
                value={merchant}
                onChange={(e) => {
                  const val = e.target.value;
                  setMerchant(val);
                  if (fieldErrors.merchant) setFieldErrors((p) => ({ ...p, merchant: undefined }));
                  if (!editingTransaction && type !== 'transfer' && !categoryManuallyChosen) {
                    const rule = matchMerchantRule(val, state.rules ?? []);
                    if (rule) {
                      setCategoryId(rule.categoryId);
                      if (rule.memberId) setMemberId(rule.memberId);
                      if (rule.tags && rule.tags.length > 0 && !tagsText.trim()) {
                        setTagsText(rule.tags.join(', '));
                      }
                      setMatchedRulePattern(rule.pattern);
                    } else {
                      setMatchedRulePattern(null);
                    }
                  }
                }}
                placeholder={
                  type === 'income' ? t('qa.incomePlaceholder') : t('qa.expensePlaceholder')
                }
                className={`min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#18201d] dark:bg-[#15211e] dark:text-white ${
                  fieldErrors.merchant
                    ? 'border-[#ba1a1a]'
                    : 'border-[#cfc7b8] dark:border-[#2a3b35]'
                }`}
              />
              {fieldErrors.merchant && (
                <p id="qa-merchant-err" className="mt-1 text-[11px] font-semibold text-[#ba1a1a]">
                  {fieldErrors.merchant}
                </p>
              )}
              {!fieldErrors.merchant && matchedRulePattern && (
                <p className="mt-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#6ac0b6]">
                  {t('qa.autoMatchedRule', { pattern: matchedRulePattern })}
                </p>
              )}
            </div>
          </div>

          {/* Active Account & Currency Confirmation Bar */}
          <div className="rounded-xl border border-[#d7cfc2] bg-[#f7f4ee] px-3.5 py-2.5 dark:border-[#2a3b35] dark:bg-[#15211e]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#18201d] dark:text-white">
                {t('qa.activeAccountBar', {
                  account: accName(activeAccount),
                  currency: `${currency} (${CURRENCY_META[currency]?.symbol ?? '₹'})`,
                })}
              </span>
              <button
                type="button"
                aria-expanded={showAccountEditor}
                onClick={() => setShowAccountEditor((v) => !v)}
                className="wdw-btn-quiet px-2 py-1 text-xs font-bold"
              >
                {t('qa.changeAccount')}
              </button>
            </div>

            {showAccountEditor && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#18201d]/10 pt-3 sm:grid-cols-3 dark:border-[#24342f]">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#404944] dark:text-[#bfc9c3]">
                    {type === 'transfer' ? t('qa.fromAccount') : t('qa.account')}
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                  >
                    {availableAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {accName(a)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#404944] dark:text-[#bfc9c3]">
                    {t('qa.currency')}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                  >
                    {Object.entries(CURRENCY_META).map(([code, meta]) => (
                      <option key={code} value={code}>
                        {code} ({meta.symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#404944] dark:text-[#bfc9c3]">
                    {t('qa.member')}
                  </label>
                  <select
                    value={memberId}
                    disabled={roleCapabilities.isDependent}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs text-[#18201d] disabled:opacity-75 dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                  >
                    {availableMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.avatar} {memName(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Optional Occasional Details Disclosure (notes, receipt, splits, tags, status) */}
          <div className="rounded-xl border border-[#18201d]/10 bg-white dark:border-[#24342f] dark:bg-[#121c19]">
            <button
              type="button"
              aria-expanded={showMoreOptions}
              onClick={() => setShowMoreOptions((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#404944] hover:text-[#18201d] dark:text-[#bfc9c3] dark:hover:text-white"
            >
              <span>{t('qa.moreOptions')}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition ${showMoreOptions ? 'rotate-180' : ''}`}
              />
            </button>

            {showMoreOptions && (
              <div className="space-y-4 border-t border-[#18201d]/10 p-3.5 dark:border-[#24342f]">
                {type === 'expense' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !enableCategorySplit;
                        setEnableCategorySplit(next);
                        if (next && categorySplits.length === 0) {
                          const parsedTotal = parseAmountShorthand(amount);
                          const total = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;
                          const [firstHalfMinor, secondHalfMinor] = allocateMinorUnitsEvenly(
                            toMinorUnits(total),
                            2
                          );
                          setCategorySplits([
                            { categoryId, amount: fromMinorUnits(firstHalfMinor ?? 0), note: '' },
                            {
                              categoryId: filteredCategories[1]?.id ?? categoryId,
                              amount: fromMinorUnits(secondHalfMinor ?? 0),
                              note: '',
                            },
                          ]);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        enableCategorySplit
                          ? 'border-[#0F766E] bg-[#9cf2e8]/30 text-[#003430] dark:bg-[#004d47]/50 dark:text-[#9cf2e8]'
                          : 'border-[#cfc7b8] text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]'
                      }`}
                    >
                      <Split className="h-3.5 w-3.5" />
                      {t('qa.splitCats')}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!enableMemberSplit) handleEqualMemberSplit();
                        else setEnableMemberSplit(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        enableMemberSplit
                          ? 'border-[#D97706] bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#ffdcc3]'
                          : 'border-[#cfc7b8] text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      {t('qa.splitMembers')}
                    </button>
                  </div>
                )}

                {enableCategorySplit && type === 'expense' && (
                  <div className="rounded-xl border border-[#0F766E]/25 bg-[#9cf2e8]/20 p-3 dark:border-[#0F766E]/40 dark:bg-[#004d47]/25">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#003430] dark:text-[#9cf2e8]">
                        {t('qa.catSplitHeading')}
                      </span>
                      <button
                        type="button"
                        onClick={handleAddCategorySplitRow}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
                      >
                        <Plus className="h-3.5 w-3.5" /> {t('qa.addRow')}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {categorySplits.map((sp, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <select
                            value={sp.categoryId}
                            onChange={(e) =>
                              setCategorySplits((prev) =>
                                prev.map((item, idx) =>
                                  idx === i ? { ...item, categoryId: e.target.value } : item
                                )
                              )
                            }
                            className="flex-1 rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          >
                            {filteredCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.icon} {catName(c)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            value={sp.amount}
                            onChange={(e) =>
                              setCategorySplits((prev) =>
                                prev.map((item, idx) =>
                                  idx === i
                                    ? { ...item, amount: parseFloat(e.target.value) || 0 }
                                    : item
                                )
                              )
                            }
                            className="font-numeric w-28 rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs dark:border-[#2a3b35] dark:bg-[#15211e]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCategorySplits((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="rounded p-1 text-[#5a635e] hover:text-[#ba1a1a]"
                            aria-label={t('qa.removeSplitRow')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {enableMemberSplit && type === 'expense' && (
                  <div className="rounded-xl border border-[#D97706]/30 bg-[#FEF3C7]/60 p-3 dark:border-[#904d00]/50 dark:bg-[#904d00]/20">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#904d00] dark:text-[#ffdcc3]">
                        {t('qa.memberShareHeading')}
                      </span>
                      <button
                        type="button"
                        onClick={handleEqualMemberSplit}
                        className="text-xs font-semibold text-[#904d00] hover:underline dark:text-[#fe932c]"
                      >
                        {t('qa.splitEqually')}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {memberSplits.map((sp, idx) => {
                        const mem = state.members.find((m) => m.id === sp.memberId);
                        return (
                          <div
                            key={sp.memberId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 dark:bg-[#15211e]"
                          >
                            <span className="text-xs font-medium">
                              {mem?.avatar} {memName(mem)}
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              value={sp.amount}
                              onChange={(e) =>
                                setMemberSplits((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, amount: parseFloat(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              className="font-numeric w-24 rounded-md border border-[#cfc7b8] px-2 py-1 text-right text-xs dark:border-[#2a3b35] dark:bg-[#121c19]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]">
                      {t('qa.tags')}
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder={t('qa.tagsPlaceholder')}
                      className="min-h-[40px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-1.5 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]">
                      {t('qa.statusReceipt')}
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                        className="min-h-[40px] rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1.5 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                      >
                        <option value="cleared">{txStatusLabel('cleared')}</option>
                        <option value="pending">{txStatusLabel('pending')}</option>
                      </select>
                      <label className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#cfc7b8] px-2.5 py-1.5 text-xs font-medium text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]">
                        <Upload className="h-3.5 w-3.5" />
                        <span className="truncate">
                          {receiptName
                            ? `${receiptName}${receiptSizeBytes ? ` (${formatBytes(receiptSizeBytes)})` : ''}`
                            : t('qa.attachReceipt')}
                        </span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => void handleReceiptUpload(e)}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#404944] dark:text-[#bfc9c3]">
                    {t('qa.notes')}
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('qa.notesPlaceholder')}
                    className="w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={closeQuickAdd}
              className="wdw-btn-secondary min-h-[44px] px-4 py-2 text-sm font-semibold"
            >
              {t('layout.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="wdw-btn-primary min-h-[44px] px-5 py-2 text-sm font-semibold shadow-sm disabled:opacity-60"
            >
              {submitting
                ? t('qa.saving')
                : saveFailed
                ? t('qa.retrySave')
                : editingTransaction
                ? t('qa.saveChanges')
                : t('qa.saveTx')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
