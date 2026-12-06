import {
  createIndianSampleState,
  INDIAN_SAMPLE_GROCERIES_CAT_ID,
} from './indianSampleSeed';
import type { AppLanguage, AppState, Transaction } from '../types/finance';
import { todayISO } from '../utils/calculations';

export const SAMPLE_AMUL_BILL_ID = 'in-tx-amul-450';
export const SAMPLE_OVERLAY_STORAGE_KEY = 'dhanora_sample_overlay_v1';

export function readSampleAmulBillFlag(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(SAMPLE_OVERLAY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSampleAmulBillFlag(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (enabled) {
      localStorage.setItem(SAMPLE_OVERLAY_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(SAMPLE_OVERLAY_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function createSampleAmulTransaction(monthKey?: string): Transaction {
  const activeMonth =
    monthKey && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)
      ? monthKey
      : todayISO().slice(0, 7);
  return {
    id: SAMPLE_AMUL_BILL_ID,
    type: 'expense',
    amount: 450,
    currency: 'INR',
    baseAmount: 450,
    date: `${activeMonth}-16`,
    merchant: 'Amul Parlour · Milk & Curd',
    categoryId: INDIAN_SAMPLE_GROCERIES_CAT_ID,
    memberId: 'in-m-meera',
    accountId: 'in-acc-hdfc',
    note: 'Monthly milk, curd & buttermilk delivery',
    tags: ['sample', 'dairy'],
    status: 'cleared',
    createdAt: `${activeMonth}-16T08:15:00Z`,
  };
}

export function applySampleAmulOverlay(
  state: AppState,
  includeAmulBill: boolean,
  monthKey?: string
): AppState {
  const withoutAmul = state.transactions.filter((tx) => tx.id !== SAMPLE_AMUL_BILL_ID);
  if (!includeAmulBill) {
    return { ...state, transactions: withoutAmul };
  }
  const amulTx = createSampleAmulTransaction(monthKey);
  return { ...state, transactions: [amulTx, ...withoutAmul] };
}

export function getEffectiveIndianSampleState(
  language: AppLanguage,
  includeAmulBill: boolean,
  monthKey?: string
): AppState {
  const base = createIndianSampleState(language);
  return applySampleAmulOverlay(base, includeAmulBill, monthKey);
}
