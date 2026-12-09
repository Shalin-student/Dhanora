import { useCallback, useRef, useState } from 'react';
import type {
  Account,
  ActivityEntityType,
  AppSettings,
  AppState,
  AuthSession,
  Category,
  CsvPreset,
  CurrencyCode,
  DebtItem,
  EmergencyVaultMeta,
  FamilyMember,
  InsurancePolicy,
  InvestmentHolding,
  MerchantRule,
  ReceiptRecord,
  RecurringRule,
  SavingsGoal,
  SipPlan,
  Transaction,
} from '../../types/finance';
import { applyRulesToTransactions, runDueAutoPost } from '../../utils/automation';
import { computeClearedAccountBalance, todayISO } from '../../utils/calculations';
import { convertCurrency, formatMoney } from '../../utils/currency';
import { estimateDataUrlBytes } from '../../utils/image';
import { DEMO_HOUSEHOLD_ID } from '../../utils/auth';
import {
  localizeAccountName,
  localizeMemberName,
  localizeMonthLabel,
  localizeTxStatus,
  localizeTxType,
  type TranslationKey,
} from '../../i18n';
import {
  clearAllReceiptRecords,
  deleteReceiptRecord,
  getReceiptRecord,
  purgeOrphanReceipts,
  sanitizeAndMigrateState,
  saveAppStateToRepo,
  saveReceiptRecord,
} from '../../storage/repository';
import {
  deleteServerReceipt,
  pushServerReceipt,
  type SyncClientConfig,
} from '../../storage/syncClient';
import { financeReducer, type FinanceAction } from '../../store/financeReducer';
import type { ToastAction } from '../toasts/useToastQueue';
import type { SyncStatus } from '../sync/useSyncFeature';
import { LANGUAGE_KEY } from '../auth/authBootstrap';
import { defaultQueryCache } from '../query/queryCache';

export interface TransactionSaveResult {
  ok: boolean;
  txId?: string;
  monthKey?: string;
  persistence?: 'device' | 'synced';
  error?: string;
}

export interface TransactionSaveNotice {
  id: string;
  isEdit: boolean;
  merchant: string;
  amount: number;
  currency: CurrencyCode;
  monthKey: string;
  persistence: 'device' | 'synced';
}

export function useLedgerFeature({
  stateRef,
  authSessionRef,
  syncStatusRef,
  selectedMonthRef,
  setSelectedMonth,
  setRawSelectedMemberId,
  suppressNextRepoSaveRef,
  dispatch,
  getSyncConfig,
  markMutated,
  recordAudit,
  pushToast,
  tr,
}: {
  stateRef: React.MutableRefObject<AppState>;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  syncStatusRef: React.MutableRefObject<SyncStatus>;
  selectedMonthRef: React.MutableRefObject<string>;
  setSelectedMonth: React.Dispatch<React.SetStateAction<string>>;
  setRawSelectedMemberId: React.Dispatch<React.SetStateAction<string | 'all'>>;
  suppressNextRepoSaveRef: React.MutableRefObject<boolean>;
  dispatch: React.Dispatch<FinanceAction>;
  getSyncConfig: () => SyncClientConfig;
  markMutated: () => void;
  recordAudit: (action: string, summary: string, entityType: ActivityEntityType) => void;
  pushToast: (
    message: string,
    undo?: () => void,
    onFinalize?: () => void,
    action?: ToastAction
  ) => void;
  tr: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}) {
  const [lastSaveNotice, setLastSaveNotice] = useState<TransactionSaveNotice | null>(null);
  const dismissLastSaveNotice = useCallback(() => setLastSaveNotice(null), []);
  const committedRequestIdsRef = useRef<Map<string, TransactionSaveResult>>(new Map());

  const buildSaveConfirmation = (opts: {
    id: string;
    isEdit: boolean;
    merchant: string;
    amount: number;
    currency: CurrencyCode;
    monthKey: string;
    persistence: 'device' | 'synced';
  }) => {
    const lang = stateRef.current.settings.language ?? 'en';
    const privacy = stateRef.current.settings.privacyMode;
    const formattedAmt = formatMoney(opts.amount, opts.currency, privacy);
    const statusLabel = opts.persistence === 'synced' ? tr('save.synced') : tr('save.onDevice');
    const notice: TransactionSaveNotice = {
      id: opts.id,
      isEdit: opts.isEdit,
      merchant: opts.merchant,
      amount: opts.amount,
      currency: opts.currency,
      monthKey: opts.monthKey,
      persistence: opts.persistence,
    };
    setLastSaveNotice(notice);

    const summaryText = opts.isEdit
      ? tr('save.updatedLine', {
          merchant: opts.merchant,
          amount: formattedAmt,
          status: statusLabel,
        })
      : tr('save.recordedLine', {
          merchant: opts.merchant,
          amount: formattedAmt,
          status: statusLabel,
        });

    const isOtherMonth = opts.monthKey !== selectedMonthRef.current;
    const monthLabel = localizeMonthLabel(opts.monthKey, lang);
    const toastMsg = isOtherMonth
      ? `${summaryText} · ${tr('save.addedToOtherMonth', { month: monthLabel })}`
      : summaryText;

    pushToast(
      toastMsg,
      undefined,
      undefined,
      isOtherMonth
        ? {
            label: tr('save.openMonth', { month: monthLabel }),
            onClick: () => setSelectedMonth(opts.monthKey),
          }
        : undefined
    );
  };

  const addTransaction = async (
    txInput: Omit<Transaction, 'id' | 'createdAt' | 'baseAmount'> & { clientRequestId?: string }
  ): Promise<TransactionSaveResult> => {
    const reqId = txInput.clientRequestId;
    if (reqId && committedRequestIdsRef.current.has(reqId)) {
      return committedRequestIdsRef.current.get(reqId)!;
    }

    const { receiptDataUrl: inlineDataUrl, clientRequestId: _cid, ...restInput } = txInput;
    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const receiptId = inlineDataUrl ? `rcpt-${txId}` : txInput.receiptId;
    const receiptSizeBytes = inlineDataUrl
      ? txInput.receiptSizeBytes ?? estimateDataUrlBytes(inlineDataUrl)
      : txInput.receiptSizeBytes;

    let pendingReceipt: ReceiptRecord | null = null;
    if (inlineDataUrl && receiptId) {
      const mimeMatch = /^data:([^;]+);/.exec(inlineDataUrl);
      pendingReceipt = {
        id: receiptId,
        txId,
        fileName: txInput.receiptName ?? 'receipt.png',
        mimeType: mimeMatch?.[1] ?? 'image/png',
        sizeBytes: receiptSizeBytes ?? 0,
        dataUrl: inlineDataUrl,
        createdAt: new Date().toISOString(),
      };
    }

    const createdTx: Transaction = {
      ...restInput,
      id: txId,
      receiptId,
      receiptSizeBytes,
      baseAmount: restInput.amount,
      createdAt: new Date().toISOString(),
    };

    const candidateState = financeReducer(stateRef.current, {
      type: 'ADD_TRANSACTION',
      payload: createdTx,
    });
    const hhId =
      authSessionRef.current?.householdId ||
      (authSessionRef.current?.isDemo ? DEMO_HOUSEHOLD_ID : 'default');

    try {
      if (pendingReceipt) {
        await saveReceiptRecord(pendingReceipt);
      }
      await saveAppStateToRepo(candidateState, hhId);
    } catch {
      return { ok: false, error: tr('qa.errStorageSave') };
    }

    markMutated();
    suppressNextRepoSaveRef.current = true;
    dispatch({
      type: 'ADD_TRANSACTION',
      payload: createdTx,
    });
    defaultQueryCache.invalidate('transactions:');

    const lang = stateRef.current.settings.language ?? 'en';
    recordAudit(
      'add',
      tr('audit.addTx', {
        txType: localizeTxType(txInput.type, lang),
        merchant: txInput.merchant,
        amount: txInput.amount,
        currency: txInput.currency,
      }),
      'transaction'
    );

    const canRemoteSync =
      import.meta.env.MODE !== 'test' &&
      Boolean(authSessionRef.current) &&
      !authSessionRef.current?.isDemo &&
      stateRef.current.settings.syncEnabled !== false &&
      syncStatusRef.current === 'synced';

    if (
      pendingReceipt &&
      import.meta.env.MODE !== 'test' &&
      stateRef.current.settings.syncEnabled !== false
    ) {
      void pushServerReceipt(getSyncConfig(), pendingReceipt);
    }

    const persistence: 'device' | 'synced' = canRemoteSync ? 'synced' : 'device';
    const monthKey = createdTx.date.slice(0, 7);
    const result: TransactionSaveResult = {
      ok: true,
      txId,
      monthKey,
      persistence,
    };
    if (reqId) {
      committedRequestIdsRef.current.set(reqId, result);
    }

    buildSaveConfirmation({
      id: `notice-${txId}`,
      isEdit: false,
      merchant: createdTx.merchant,
      amount: createdTx.amount,
      currency: createdTx.currency,
      monthKey,
      persistence,
    });

    return result;
  };

  const updateTransaction = async (
    id: string,
    patch: Partial<Transaction> & { clientRequestId?: string }
  ): Promise<TransactionSaveResult> => {
    const { receiptDataUrl: inlineDataUrl, clientRequestId: _cid, ...cleanPatch } = patch;
    const existing = stateRef.current.transactions.find((t) => t.id === id);
    let nextReceiptId = patch.receiptId ?? existing?.receiptId;
    let nextReceiptSize = patch.receiptSizeBytes ?? existing?.receiptSizeBytes;

    let pendingReceipt: ReceiptRecord | null = null;
    if (inlineDataUrl) {
      nextReceiptId = nextReceiptId ?? `rcpt-${id}`;
      nextReceiptSize = patch.receiptSizeBytes ?? estimateDataUrlBytes(inlineDataUrl);
      const mimeMatch = /^data:([^;]+);/.exec(inlineDataUrl);
      pendingReceipt = {
        id: nextReceiptId,
        txId: id,
        fileName: patch.receiptName ?? existing?.receiptName ?? 'receipt.png',
        mimeType: mimeMatch?.[1] ?? 'image/png',
        sizeBytes: nextReceiptSize,
        dataUrl: inlineDataUrl,
        createdAt: new Date().toISOString(),
      };
    }

    const finalPatch: Partial<Transaction> = {
      ...cleanPatch,
      ...(cleanPatch.amount !== undefined ? { baseAmount: cleanPatch.amount } : {}),
      receiptId: nextReceiptId,
      receiptSizeBytes: nextReceiptSize,
    };

    const candidateState = financeReducer(stateRef.current, {
      type: 'UPDATE_TRANSACTION',
      id,
      patch: finalPatch,
    });
    const hhId =
      authSessionRef.current?.householdId ||
      (authSessionRef.current?.isDemo ? DEMO_HOUSEHOLD_ID : 'default');

    try {
      if (pendingReceipt) {
        await saveReceiptRecord(pendingReceipt);
      }
      await saveAppStateToRepo(candidateState, hhId);
    } catch {
      return { ok: false, error: tr('qa.errStorageSave') };
    }

    markMutated();
    suppressNextRepoSaveRef.current = true;
    dispatch({
      type: 'UPDATE_TRANSACTION',
      id,
      patch: finalPatch,
    });
    defaultQueryCache.invalidate('transactions:');

    recordAudit(
      'edit',
      tr('audit.editTx', { name: patch.merchant ?? existing?.merchant ?? id }),
      'transaction'
    );

    if (
      pendingReceipt &&
      import.meta.env.MODE !== 'test' &&
      stateRef.current.settings.syncEnabled !== false
    ) {
      void pushServerReceipt(getSyncConfig(), pendingReceipt);
    }

    const canRemoteSync =
      import.meta.env.MODE !== 'test' &&
      Boolean(authSessionRef.current) &&
      !authSessionRef.current?.isDemo &&
      stateRef.current.settings.syncEnabled !== false &&
      syncStatusRef.current === 'synced';
    const persistence: 'device' | 'synced' = canRemoteSync ? 'synced' : 'device';
    const updatedMerchant = finalPatch.merchant ?? existing?.merchant ?? '';
    const updatedAmount = finalPatch.amount ?? existing?.amount ?? 0;
    const updatedCurrency =
      finalPatch.currency ?? existing?.currency ?? stateRef.current.settings.baseCurrency;
    const updatedMonthKey = (finalPatch.date ?? existing?.date ?? todayISO()).slice(0, 7);

    buildSaveConfirmation({
      id: `notice-edit-${id}-${Date.now()}`,
      isEdit: true,
      merchant: updatedMerchant,
      amount: updatedAmount,
      currency: updatedCurrency,
      monthKey: updatedMonthKey,
      persistence,
    });

    return {
      ok: true,
      txId: id,
      monthKey: updatedMonthKey,
      persistence,
    };
  };

  const toggleTransactionStatus = (id: string) => {
    const tx = stateRef.current.transactions.find((t) => t.id === id);
    if (!tx) return;
    markMutated();
    const nextStatus: Transaction['status'] = tx.status === 'cleared' ? 'pending' : 'cleared';
    const lang = stateRef.current.settings.language ?? 'en';
    dispatch({ type: 'MARK_TRANSACTIONS_STATUS', ids: [id], status: nextStatus });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('edit', tr('audit.editTx', { name: tx.merchant }), 'transaction');
    pushToast(
      tr('toast.updatedStatus', {
        merchant: tx.merchant,
        status: localizeTxStatus(nextStatus, lang),
      })
    );
  };

  const markTransactionsStatus = (ids: string[], status: Transaction['status']) => {
    if (ids.length === 0) return;
    markMutated();
    dispatch({ type: 'MARK_TRANSACTIONS_STATUS', ids, status });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('edit', tr('audit.editTx', { name: `${ids.length} entries` }), 'transaction');
    pushToast(tr('toast.bulkCleared', { count: ids.length }));
  };

  const reconcileAccountBalance = (accountId: string, statementBalance: number) => {
    const account = stateRef.current.accounts.find((a) => a.id === accountId);
    if (!account || !Number.isFinite(statementBalance)) return;
    const cleared = computeClearedAccountBalance(account, stateRef.current.transactions);
    const diff = Number((statementBalance - cleared).toFixed(2));
    if (Math.abs(diff) < 0.01) return;

    markMutated();
    const lang = stateRef.current.settings.language ?? 'en';
    const txType: Transaction['type'] = diff > 0 ? 'income' : 'expense';
    const absAmount = Math.abs(diff);
    const categoryId =
      stateRef.current.categories.find((c) => c.type === txType)?.id ??
      stateRef.current.categories[0]?.id ??
      'cat-shopping';
    const newTx: Transaction = {
      id: `tx-rec-adj-${Date.now()}`,
      type: txType,
      amount: absAmount,
      currency: account.currency,
      baseAmount: convertCurrency(
        absAmount,
        account.currency,
        stateRef.current.settings.baseCurrency,
        stateRef.current.settings.exchangeRates
      ),
      date: todayISO(),
      merchant: tr('acc.reconcileAdjMerchant'),
      categoryId,
      accountId: account.id,
      memberId: account.ownerId || stateRef.current.members[0]?.id || 'm-shared',
      tags: ['reconciliation'],
      note: tr('acc.reconcileAdjNote'),
      status: 'cleared',
      createdAt: new Date().toISOString(),
    };
    dispatch({ type: 'ADD_TRANSACTION', payload: newTx });
    defaultQueryCache.invalidate('transactions:');
    const accLabel = localizeAccountName(account, lang);
    recordAudit(
      'account',
      tr('audit.reconcileAccount', {
        amount: `${diff > 0 ? '+' : '-'}${absAmount}`,
        account: accLabel,
      }),
      'settings'
    );
    pushToast(
      tr('toast.reconciledAccount', {
        account: accLabel,
        diff: `${diff > 0 ? '+' : '-'}${absAmount} ${account.currency}`,
      })
    );
  };

  const attachReceiptToTransaction = async (
    txId: string,
    receipt: { fileName: string; mimeType: string; dataUrl: string; sizeBytes: number }
  ): Promise<void> => {
    markMutated();
    const receiptId = `rcpt-${txId}`;
    const rec: ReceiptRecord = {
      id: receiptId,
      txId,
      fileName: receipt.fileName,
      mimeType: receipt.mimeType,
      sizeBytes: receipt.sizeBytes,
      dataUrl: receipt.dataUrl,
      createdAt: new Date().toISOString(),
    };
    await saveReceiptRecord(rec);
    if (import.meta.env.MODE !== 'test' && stateRef.current.settings.syncEnabled !== false) {
      void pushServerReceipt(getSyncConfig(), rec);
    }
    const tx = stateRef.current.transactions.find((t) => t.id === txId);
    dispatch({
      type: 'ATTACH_RECEIPT_META',
      txId,
      receiptId,
      receiptName: receipt.fileName,
      receiptSizeBytes: receipt.sizeBytes,
    });
    recordAudit(
      'receipt',
      tr('audit.attachReceipt', {
        fileName: receipt.fileName,
        merchant: tx?.merchant ?? txId,
      }),
      'receipt'
    );
    pushToast(tr('toast.attachedReceipt', { fileName: receipt.fileName }));
  };

  const removeReceiptFromTransaction = async (txId: string): Promise<void> => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const tx = prevSnapshot.transactions.find((t) => t.id === txId);
    const receiptId = tx?.receiptId;
    const backupRecord = receiptId ? await getReceiptRecord(receiptId) : null;

    if (receiptId) {
      await deleteReceiptRecord(receiptId);
      if (import.meta.env.MODE !== 'test' && stateRef.current.settings.syncEnabled !== false) {
        void deleteServerReceipt(getSyncConfig(), receiptId);
      }
    }
    dispatch({ type: 'REMOVE_RECEIPT_META', txId });
    const merchantFallback =
      tx?.merchant ?? (stateRef.current.settings.language === 'gu' ? 'વ્યવહાર' : 'transaction');
    recordAudit('receipt', tr('audit.removeReceipt', { merchant: merchantFallback }), 'receipt');

    pushToast(tr('toast.removedReceipt', { merchant: merchantFallback }), () => {
      if (backupRecord) {
        void saveReceiptRecord(backupRecord);
        if (import.meta.env.MODE !== 'test' && stateRef.current.settings.syncEnabled !== false) {
          void pushServerReceipt(getSyncConfig(), backupRecord);
        }
      }
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot });
    });
  };

  const deleteTransactions = (ids: string[]) => {
    if (ids.length === 0) return;
    markMutated();
    const prevSnapshot = stateRef.current;
    dispatch({ type: 'DELETE_TRANSACTIONS', ids });
    defaultQueryCache.invalidate('transactions:');
    const noun = ids.length === 1 ? tr('toast.txSingular') : tr('toast.txPlural');
    recordAudit('delete', tr('audit.deleteTxs', { count: ids.length, noun }), 'transaction');
    pushToast(
      tr('toast.deletedTxs', { count: ids.length, noun }),
      () => dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot }),
      () => void purgeOrphanReceipts(stateRef.current.transactions)
    );
  };

  const importTransactions = (txs: Transaction[]) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    dispatch({ type: 'IMPORT_TRANSACTIONS', payload: txs });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('import', tr('audit.importCsv', { count: txs.length }), 'transaction');
    pushToast(tr('toast.importedTxs', { count: txs.length }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const settleMemberSplit = (txId: string, memberId: string) => {
    markMutated();
    const tx = stateRef.current.transactions.find((t) => t.id === txId);
    const mem = stateRef.current.members.find((m) => m.id === memberId);
    const lang = stateRef.current.settings.language ?? 'en';
    dispatch({ type: 'SETTLE_MEMBER_SPLIT', txId, memberId });
    recordAudit(
      'settle',
      tr('audit.toggleSplit', {
        member: mem ? localizeMemberName(mem, lang) : memberId,
        merchant: tx?.merchant ?? txId,
      }),
      'family'
    );
  };

  const settleMemberPairIous = (
    fromMemberId: string,
    toMemberId: string,
    amount: number,
    options?: { recordEntry?: boolean; accountId?: string }
  ) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const fromMem = prevSnapshot.members.find((m) => m.id === fromMemberId);
    const toMem = prevSnapshot.members.find((m) => m.id === toMemberId);
    const lang = prevSnapshot.settings.language ?? 'en';
    const fromLabel = fromMem ? localizeMemberName(fromMem, lang) : 'Member';
    const toLabel = toMem ? localizeMemberName(toMem, lang) : 'Member';
    const accountId = options?.accountId ?? prevSnapshot.accounts[0]?.id ?? '';

    const settlementTx: Transaction | undefined =
      options?.recordEntry && amount > 0 && accountId
        ? {
            id: `tx-settle-${Date.now()}`,
            type: 'transfer',
            amount,
            currency: prevSnapshot.settings.baseCurrency,
            baseAmount: amount,
            date: todayISO(),
            merchant: tr('audit.iouMerchant', { from: fromLabel, to: toLabel }),
            categoryId: 'cat-savings-tx',
            accountId,
            toAccountId: accountId,
            memberId: fromMemberId,
            tags: ['iou-settlement'],
            note: tr('audit.iouNote'),
            status: 'cleared',
            createdAt: new Date().toISOString(),
          }
        : undefined;

    dispatch({
      type: 'SETTLE_MEMBER_PAIR_IOUS',
      fromMemberId,
      toMemberId,
      settlementTx,
    });
    recordAudit(
      'settle',
      tr('audit.settlePair', { from: fromLabel, to: toLabel, amount }),
      'family'
    );
    pushToast(tr('toast.settledPair', { from: fromLabel, to: toLabel }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertMember = (member: FamilyMember) => {
    markMutated();
    const lang = stateRef.current.settings.language ?? 'en';
    dispatch({ type: 'UPSERT_MEMBER', payload: member });
    recordAudit(
      'member',
      tr('audit.upsertMember', { name: localizeMemberName(member, lang) }),
      'family'
    );
  };

  const deleteMember = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.members.find((m) => m.id === id);
    const lang = prevSnapshot.settings.language ?? 'en';
    const targetName = target ? localizeMemberName(target, lang) : id;
    dispatch({ type: 'DELETE_MEMBER', id });
    recordAudit('member', tr('audit.removeMember', { name: targetName }), 'family');
    pushToast(tr('toast.removedMember', { name: target ? targetName : '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertAccount = (account: Account) => {
    markMutated();
    dispatch({ type: 'UPSERT_ACCOUNT', payload: account });
    recordAudit('account', tr('audit.saveAccount', { name: account.name }), 'settings');
  };

  const deleteAccount = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.accounts.find((a) => a.id === id);
    dispatch({ type: 'DELETE_ACCOUNT', id });
    pushToast(tr('toast.deletedAccount', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertCategory = (category: Category) => {
    markMutated();
    dispatch({ type: 'UPSERT_CATEGORY', payload: category });
    recordAudit('budget', tr('audit.saveCategory', { name: category.name }), 'budget');
  };

  const deleteCategory = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.categories.find((c) => c.id === id);
    dispatch({ type: 'DELETE_CATEGORY', id });
    pushToast(tr('toast.deletedCategory', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertRecurring = (rule: RecurringRule) => {
    markMutated();
    dispatch({ type: 'UPSERT_RECURRING', payload: rule });
    recordAudit('bill', tr('audit.saveRecurring', { title: rule.title }), 'bill');
  };

  const deleteRecurring = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.recurring.find((r) => r.id === id);
    dispatch({ type: 'DELETE_RECURRING', id });
    pushToast(tr('toast.deletedSchedule', { title: target?.title ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const postRecurringDue = (ruleId: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const rule = prevSnapshot.recurring.find((r) => r.id === ruleId);
    if (!rule) return;
    dispatch({
      type: 'POST_RECURRING_DUE',
      ruleId,
      postedTxId: `tx-rec-${Date.now()}`,
      createdAt: new Date().toISOString(),
    });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('bill', tr('audit.postRecurring', { title: rule.title }), 'bill');
    pushToast(tr('toast.postedTitle', { title: rule.title }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertGoal = (goal: SavingsGoal) => {
    markMutated();
    dispatch({ type: 'UPSERT_GOAL', payload: goal });
    recordAudit('goal', tr('audit.saveGoal', { name: goal.name }), 'goal');
  };

  const contributeGoal = (
    goalId: string,
    amount: number,
    fromAccountId: string,
    memberId: string
  ) => {
    if (amount <= 0) return;
    markMutated();
    const goal = stateRef.current.goals.find((g) => g.id === goalId);
    dispatch({
      type: 'CONTRIBUTE_GOAL',
      goalId,
      amount,
      fromAccountId,
      memberId,
      txId: `tx-goal-${Date.now()}`,
      date: todayISO(),
      createdAt: new Date().toISOString(),
    });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('goal', tr('audit.contribGoal', { amount, name: goal?.name ?? goalId }), 'goal');
    pushToast(tr('toast.goalContribution'));
  };

  const deleteGoal = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.goals.find((g) => g.id === id);
    dispatch({ type: 'DELETE_GOAL', id });
    pushToast(tr('toast.deletedGoal', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertDebt = (debt: DebtItem) => {
    markMutated();
    dispatch({ type: 'UPSERT_DEBT', payload: debt });
  };

  const recordDebtPayment = (
    debtId: string,
    amount: number,
    fromAccountId: string,
    memberId: string
  ) => {
    if (amount <= 0) return;
    markMutated();
    const debt = stateRef.current.debts.find((d) => d.id === debtId);
    dispatch({
      type: 'RECORD_DEBT_PAYMENT',
      debtId,
      amount,
      fromAccountId,
      memberId,
      txId: `tx-debt-${Date.now()}`,
      date: todayISO(),
      createdAt: new Date().toISOString(),
    });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('debt', tr('audit.debtPayment', { amount, name: debt?.name ?? debtId }), 'debt');
    pushToast(tr('toast.debtPayment'));
  };

  const deleteDebt = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = prevSnapshot.debts.find((d) => d.id === id);
    dispatch({ type: 'DELETE_DEBT', id });
    pushToast(tr('toast.deletedDebt', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertRule = (rule: MerchantRule) => {
    markMutated();
    dispatch({ type: 'UPSERT_RULE', payload: rule });
    recordAudit('rule', tr('audit.saveRule', { pattern: rule.pattern }), 'rule');
  };

  const deleteRule = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = (prevSnapshot.rules ?? []).find((r) => r.id === id);
    dispatch({ type: 'DELETE_RULE', id });
    pushToast(tr('toast.deletedRule', { pattern: target?.pattern ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertInvestment = (holding: InvestmentHolding) => {
    markMutated();
    dispatch({ type: 'UPSERT_INVESTMENT', payload: holding });
    recordAudit('goal', tr('audit.saveInvestment', { symbol: holding.symbol }), 'goal');
  };

  const deleteInvestment = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = (prevSnapshot.investments ?? []).find((h) => h.id === id);
    dispatch({ type: 'DELETE_INVESTMENT', id });
    pushToast(tr('toast.deletedInvestment', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertSip = (sip: SipPlan) => {
    markMutated();
    dispatch({ type: 'UPSERT_SIP', payload: sip });
  };

  const deleteSip = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = (prevSnapshot.sips ?? []).find((s) => s.id === id);
    dispatch({ type: 'DELETE_SIP', id });
    pushToast(tr('toast.deletedSip', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const recordSipInstallment = (sipId: string) => {
    const sip = (stateRef.current.sips ?? []).find((s) => s.id === sipId);
    if (!sip) return;
    markMutated();
    const prevSnapshot = stateRef.current;
    dispatch({
      type: 'EXECUTE_SIP_INSTALLMENT',
      sipId,
      txId: `tx-sip-${Date.now()}`,
      date: todayISO(),
      createdAt: new Date().toISOString(),
    });
    defaultQueryCache.invalidate('transactions:');
    recordAudit(
      'goal',
      tr('audit.recordSip', { amount: sip.monthlyAmount, name: sip.name }),
      'goal'
    );
    pushToast(tr('toast.investedSip', { name: sip.name }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const upsertPolicy = (policy: InsurancePolicy) => {
    markMutated();
    dispatch({ type: 'UPSERT_POLICY', payload: policy });
    recordAudit('settings', tr('audit.savePolicy', { name: policy.name }), 'settings');
  };

  const deletePolicy = (id: string) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const target = (prevSnapshot.policies ?? []).find((p) => p.id === id);
    dispatch({ type: 'DELETE_POLICY', id });
    pushToast(tr('toast.deletedPolicy', { name: target?.name ?? '' }), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const updateEmergencyInfo = (info: EmergencyVaultMeta) => {
    markMutated();
    dispatch({ type: 'UPDATE_EMERGENCY_INFO', payload: info });
    recordAudit('settings', tr('audit.updateEmergency'), 'settings');
    pushToast(tr('toast.savedEmergency'));
  };

  const applyRulesToExistingTransactions = (): number => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const { updatedCount } = applyRulesToTransactions(
      prevSnapshot.transactions,
      prevSnapshot.rules ?? []
    );
    if (updatedCount > 0) {
      dispatch({ type: 'APPLY_RULES_TO_EXISTING' });
      defaultQueryCache.invalidate('transactions:');
      recordAudit('rule', tr('audit.applyRules', { count: updatedCount }), 'rule');
      pushToast(
        tr('toast.updatedRulesCount', {
          count: updatedCount,
          noun: updatedCount === 1 ? tr('toast.txSingular') : tr('toast.txPlural'),
        }),
        () => dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
      );
    } else {
      pushToast(tr('toast.allRulesMatch'));
    }
    return updatedCount;
  };

  const runAutoPostNow = (): number => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const { postedCount, postedTitles } = runDueAutoPost(prevSnapshot);
    if (postedCount > 0) {
      dispatch({ type: 'RUN_DUE_AUTOPOST' });
      defaultQueryCache.invalidate('transactions:');
      recordAudit('bill', tr('audit.autoPost', { count: postedCount }), 'bill');
      pushToast(
        tr('toast.autoPostedCount', {
          count: postedCount,
          noun: postedCount === 1 ? tr('toast.itemSingular') : tr('toast.itemPlural'),
          titles: postedTitles.join(', '),
        }),
        () => dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
      );
    } else {
      pushToast(tr('toast.noAutoPostDue'));
    }
    return postedCount;
  };

  const upsertCsvPreset = (preset: CsvPreset) => {
    markMutated();
    dispatch({ type: 'UPSERT_CSV_PRESET', payload: preset });
    pushToast(tr('toast.savedPreset', { name: preset.name }));
  };

  const deleteCsvPreset = (id: string) => {
    markMutated();
    const target = (stateRef.current.settings.csvPresets ?? []).find((p) => p.id === id);
    dispatch({ type: 'DELETE_CSV_PRESET', id });
    if (target) {
      pushToast(tr('toast.deletedPreset', { name: target.name }));
    }
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    markMutated();
    if (patch.language) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LANGUAGE_KEY, patch.language);
        }
      } catch {
        // ignore
      }
    }
    dispatch({ type: 'UPDATE_SETTINGS', patch });
  };

  const restoreState = async (nextState: AppState, receiptsToRestore?: ReceiptRecord[]) => {
    markMutated();
    const prevSnapshot = stateRef.current;
    const { cleanState, extractedReceipts } = await sanitizeAndMigrateState(nextState);

    for (const r of [...extractedReceipts, ...(receiptsToRestore ?? [])]) {
      await saveReceiptRecord(r);
      if (import.meta.env.MODE !== 'test' && cleanState.settings.syncEnabled !== false) {
        void pushServerReceipt(getSyncConfig(), r);
      }
    }

    dispatch({ type: 'RESTORE_STATE', payload: cleanState });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('restore', tr('audit.restoreBackup'), 'settings');
    pushToast(tr('toast.backupRestored'), () =>
      dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot })
    );
  };

  const resetToDemo = () => {
    markMutated();
    const prevSnapshot = stateRef.current;
    dispatch({ type: 'RESET_TO_DEMO' });
    defaultQueryCache.invalidate('transactions:');
    setRawSelectedMemberId('all');
    setSelectedMonth(todayISO().slice(0, 7));
    pushToast(
      tr('toast.demoLoaded'),
      () => dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot }),
      () => void clearAllReceiptRecords()
    );
  };

  const clearAllData = () => {
    markMutated();
    const prevSnapshot = stateRef.current;
    dispatch({ type: 'CLEAR_ALL_DATA' });
    defaultQueryCache.invalidate('transactions:');
    pushToast(
      tr('toast.clearedData'),
      () => dispatch({ type: 'RESTORE_STATE', payload: prevSnapshot }),
      () => void clearAllReceiptRecords()
    );
  };

  const dispatchStarterTemplate = (nextState: AppState) => {
    markMutated();
    dispatch({ type: 'RESTORE_STATE', payload: nextState });
    defaultQueryCache.invalidate('transactions:');
    recordAudit('template', 'Applied household starter template', 'settings');
  };

  return {
    lastSaveNotice,
    setLastSaveNotice,
    dismissLastSaveNotice,
    addTransaction,
    updateTransaction,
    toggleTransactionStatus,
    markTransactionsStatus,
    reconcileAccountBalance,
    attachReceiptToTransaction,
    removeReceiptFromTransaction,
    deleteTransactions,
    importTransactions,
    settleMemberSplit,
    settleMemberPairIous,
    upsertMember,
    deleteMember,
    upsertAccount,
    deleteAccount,
    upsertCategory,
    deleteCategory,
    upsertRecurring,
    deleteRecurring,
    postRecurringDue,
    upsertGoal,
    contributeGoal,
    deleteGoal,
    upsertDebt,
    recordDebtPayment,
    deleteDebt,
    upsertRule,
    deleteRule,
    upsertInvestment,
    deleteInvestment,
    upsertSip,
    deleteSip,
    recordSipInstallment,
    upsertPolicy,
    deletePolicy,
    updateEmergencyInfo,
    applyRulesToExistingTransactions,
    runAutoPostNow,
    upsertCsvPreset,
    deleteCsvPreset,
    updateSettings,
    restoreState,
    resetToDemo,
    clearAllData,
    dispatchStarterTemplate,
  };
}
