import type {
  Account,
  AppLanguage,
  Category,
  CurrencyCode,
  FamilyMember,
  MerchantRule,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  localizeAccountName,
  localizeCategoryName,
  localizeEntityText,
  localizeMemberName,
  localizeTxStatus,
  localizeTxType,
} from '../i18n/localize';
import { matchMerchantRule } from './automation';
import { convertCurrency } from './currency';

function escapeCsvCell(val: string | number | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const GU_CSV_HEADERS = [
  'તારીખ',
  'પ્રકાર',
  'દુકાનદાર / વિગત',
  'શ્રેણી',
  'રકમ',
  'ચલણ',
  'મૂળ રકમ',
  'ખાતું',
  'જમા ખાતું',
  'સભ્ય',
  'સ્થિતિ',
  'ટૅગ્સ',
  'નોંધ',
];

const EN_CSV_HEADERS = [
  'Date',
  'Type',
  'Merchant',
  'Category',
  'Amount',
  'Currency',
  'BaseAmount',
  'Account',
  'ToAccount',
  'Member',
  'Status',
  'Tags',
  'Note',
];

export function exportTransactionsToCsv(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  members: FamilyMember[],
  language: AppLanguage = 'en'
): string {
  const catMap = new Map(categories.map((c) => [c.id, localizeCategoryName(c, language)]));
  const accMap = new Map(accounts.map((a) => [a.id, localizeAccountName(a, language)]));
  const memMap = new Map(members.map((m) => [m.id, localizeMemberName(m, language)]));

  const headers = language === 'gu' ? GU_CSV_HEADERS : EN_CSV_HEADERS;

  const rows = transactions.map((tx) =>
    [
      tx.date,
      language === 'gu' ? localizeTxType(tx.type, 'gu') : tx.type,
      localizeEntityText(tx.merchant, language),
      catMap.get(tx.categoryId) ?? tx.categoryId,
      tx.amount,
      tx.currency,
      tx.baseAmount,
      accMap.get(tx.accountId) ?? tx.accountId,
      tx.toAccountId ? accMap.get(tx.toAccountId) ?? tx.toAccountId : '',
      memMap.get(tx.memberId) ?? tx.memberId,
      language === 'gu' ? localizeTxStatus(tx.status, 'gu') : tx.status,
      tx.tags.join(';'),
      tx.note,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function parseCsvText(rawText: string): string[][] {
  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          lines.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }
  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== '')) {
    lines.push(currentRow);
  }
  return lines;
}

export interface CsvColumnMapping {
  dateCol: number;
  merchantCol: number;
  amountCol: number;
  typeCol: number;
  categoryCol: number;
  noteCol: number;
  debitCol?: number;
  creditCol?: number;
}

export interface BankCsvPresetDefinition {
  id: 'hdfc' | 'icici' | 'sbi' | 'axis' | 'kotak' | 'dhanora';
  label: string;
  labelGu: string;
  dateHints: string[];
  merchantHints: string[];
  debitHints: string[];
  creditHints: string[];
  amountHints: string[];
  typeHints: string[];
  categoryHints: string[];
  noteHints: string[];
}

export const INDIAN_BANK_CSV_PRESETS: BankCsvPresetDefinition[] = [
  {
    id: 'hdfc',
    label: 'HDFC Bank',
    labelGu: 'HDFC બેંક',
    dateHints: ['date', 'txn date', 'value dt'],
    merchantHints: ['narration', 'description'],
    debitHints: ['withdrawal amt', 'withdrawal', 'debit'],
    creditHints: ['deposit amt', 'deposit', 'credit'],
    amountHints: ['amount'],
    typeHints: ['type', 'dr/cr'],
    categoryHints: ['category'],
    noteHints: ['chq./ref.no.', 'ref no', 'reference', 'note'],
  },
  {
    id: 'icici',
    label: 'ICICI Bank',
    labelGu: 'ICICI બેંક',
    dateHints: ['transaction date', 'value date', 'date'],
    merchantHints: ['transaction remarks', 'remarks', 'particulars'],
    debitHints: ['withdrawal amount', 'withdrawal', 'debit'],
    creditHints: ['deposit amount', 'deposit', 'credit'],
    amountHints: ['amount'],
    typeHints: ['type'],
    categoryHints: ['category'],
    noteHints: ['cheque number', 'ref', 'note'],
  },
  {
    id: 'sbi',
    label: 'SBI',
    labelGu: 'SBI બેંક',
    dateHints: ['txn date', 'value date', 'date'],
    merchantHints: ['description', 'particulars', 'narration'],
    debitHints: ['debit', 'withdrawal'],
    creditHints: ['credit', 'deposit'],
    amountHints: ['amount'],
    typeHints: ['type'],
    categoryHints: ['category'],
    noteHints: ['ref no./cheque no.', 'ref no', 'note'],
  },
  {
    id: 'axis',
    label: 'Axis Bank',
    labelGu: 'Axis બેંક',
    dateHints: ['tran date', 'transaction date', 'date'],
    merchantHints: ['particulars', 'description', 'narration'],
    debitHints: ['dr', 'debit', 'withdrawal'],
    creditHints: ['cr', 'credit', 'deposit'],
    amountHints: ['amount'],
    typeHints: ['type', 'dr/cr'],
    categoryHints: ['category'],
    noteHints: ['chqno', 'ref', 'note'],
  },
  {
    id: 'kotak',
    label: 'Kotak Mahindra',
    labelGu: 'Kotak બેંક',
    dateHints: ['transaction date', 'date'],
    merchantHints: ['description', 'narration', 'particulars'],
    debitHints: ['debit', 'withdrawal'],
    creditHints: ['credit', 'deposit'],
    amountHints: ['amount'],
    typeHints: ['dr / cr', 'dr/cr', 'type'],
    categoryHints: ['category'],
    noteHints: ['chq / ref no.', 'ref', 'note'],
  },
  {
    id: 'dhanora',
    label: 'Dhanora / Standard CSV',
    labelGu: 'ધનોરા / સામાન્ય CSV',
    dateHints: ['date', 'તારીખ'],
    merchantHints: ['merchant', 'description', 'payee', 'દુકાનદાર'],
    debitHints: ['debit', 'withdrawal'],
    creditHints: ['credit', 'deposit'],
    amountHints: ['amount', 'baseamount', 'રકમ'],
    typeHints: ['type', 'પ્રકાર'],
    categoryHints: ['category', 'શ્રેણી'],
    noteHints: ['note', 'memo', 'નોંધ'],
  },
];

const MONTHS_SHORT: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function expandYear(yr: number): number {
  if (yr >= 100) return yr;
  return yr >= 70 ? 1900 + yr : 2000 + yr;
}

function buildIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Parses ISO (YYYY-MM-DD), Indian bank (DD/MM/YYYY, DD-MM-YY, DD-MMM-YY, DD MMM YYYY),
 * and US (MM/DD/YYYY when second component > 12) date strings into YYYY-MM-DD.
 */
export function parseFlexibleCsvDate(rawInput: string): string | null {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(raw);
  if (isoMatch) {
    return buildIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // 2. DD-MMM-YYYY / DD-MMM-YY / DD MMM YYYY (e.g. 04-Dec-2026, 04 Dec 26)
  const namedMonthMatch = /^(\d{1,2})[\s/-]+([A-Za-z]{3,4})[\s/-]+(\d{2,4})/.exec(raw);
  if (namedMonthMatch) {
    const day = Number(namedMonthMatch[1]);
    const month = MONTHS_SHORT[namedMonthMatch[2].toLowerCase()];
    const year = expandYear(Number(namedMonthMatch[3]));
    if (month) return buildIsoDate(year, month, day);
  }

  // 3. Numeric slash/dash/dot: DD/MM/YYYY (Indian default) or MM/DD/YYYY when second part > 12
  const numericMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(raw);
  if (numericMatch) {
    const a = Number(numericMatch[1]);
    const b = Number(numericMatch[2]);
    const year = expandYear(Number(numericMatch[3]));
    if (b > 12 && a <= 12) {
      return buildIsoDate(year, a, b);
    }
    return buildIsoDate(year, b, a);
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function findHeaderIndex(normHeaders: string[], hints: string[]): number {
  for (const hint of hints) {
    const exact = normHeaders.findIndex((h) => h === hint);
    if (exact >= 0) return exact;
  }
  for (const hint of hints) {
    const partial = normHeaders.findIndex((h) => h.includes(hint));
    if (partial >= 0) return partial;
  }
  return -1;
}

export function buildMappingForBankPreset(
  headers: string[],
  preset: BankCsvPresetDefinition
): CsvColumnMapping {
  const norm = headers.map((h) => String(h || '').trim().toLowerCase());
  const dateCol = findHeaderIndex(norm, preset.dateHints);
  const merchantCol = findHeaderIndex(norm, preset.merchantHints);
  const debitCol = findHeaderIndex(norm, preset.debitHints);
  const creditCol = findHeaderIndex(norm, preset.creditHints);
  const amountCol =
    debitCol >= 0 || creditCol >= 0 ? -1 : findHeaderIndex(norm, preset.amountHints);
  const typeCol = findHeaderIndex(norm, preset.typeHints);
  const categoryCol = findHeaderIndex(norm, preset.categoryHints);
  const noteCol = findHeaderIndex(norm, preset.noteHints);

  return {
    dateCol: dateCol >= 0 ? dateCol : 0,
    merchantCol: merchantCol >= 0 ? merchantCol : Math.min(1, Math.max(0, headers.length - 1)),
    amountCol:
      debitCol >= 0 || creditCol >= 0
        ? -1
        : amountCol >= 0
        ? amountCol
        : Math.min(2, Math.max(0, headers.length - 1)),
    debitCol,
    creditCol,
    typeCol,
    categoryCol,
    noteCol,
  };
}

export function detectBankCsvPreset(headers: string[]): {
  preset: BankCsvPresetDefinition;
  mapping: CsvColumnMapping;
  confidence: 'bank' | 'generic';
} {
  const norm = headers.map((h) => String(h || '').trim().toLowerCase());
  const joined = norm.join(' | ');

  // Specific Indian bank signature detection
  if (joined.includes('narration') && (joined.includes('withdrawal amt') || joined.includes('deposit amt'))) {
    const preset = INDIAN_BANK_CSV_PRESETS[0];
    return { preset, mapping: buildMappingForBankPreset(headers, preset), confidence: 'bank' };
  }
  if (joined.includes('transaction remarks') && (joined.includes('withdrawal') || joined.includes('deposit'))) {
    const preset = INDIAN_BANK_CSV_PRESETS[1];
    return { preset, mapping: buildMappingForBankPreset(headers, preset), confidence: 'bank' };
  }
  if (joined.includes('txn date') && joined.includes('debit') && joined.includes('credit')) {
    const preset = INDIAN_BANK_CSV_PRESETS[2];
    return { preset, mapping: buildMappingForBankPreset(headers, preset), confidence: 'bank' };
  }
  if (joined.includes('tran date') && joined.includes('particulars') && (norm.includes('dr') || norm.includes('cr'))) {
    const preset = INDIAN_BANK_CSV_PRESETS[3];
    return { preset, mapping: buildMappingForBankPreset(headers, preset), confidence: 'bank' };
  }
  if (joined.includes('transaction date') && joined.includes('debit') && joined.includes('credit')) {
    const preset = INDIAN_BANK_CSV_PRESETS[4];
    return { preset, mapping: buildMappingForBankPreset(headers, preset), confidence: 'bank' };
  }

  // Fallback: Dhanora / generic auto-header mapping
  const genericPreset = INDIAN_BANK_CSV_PRESETS[5];
  const mapping = buildMappingForBankPreset(headers, genericPreset);
  const hasSeparateDebitCredit = (mapping.debitCol ?? -1) >= 0 && (mapping.creditCol ?? -1) >= 0;
  return {
    preset: genericPreset,
    mapping,
    confidence: hasSeparateDebitCredit ? 'bank' : 'generic',
  };
}

function parseMonetaryCell(raw: string | undefined): number {
  const cleaned = String(raw ?? '')
    .replace(/(?:rs\.?|inr|₹|\$|,|\s)/gi, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '--') return Number.NaN;
  return parseFloat(cleaned);
}

export function buildTransactionFingerprint(
  date: string,
  amount: number,
  merchant: string
): string {
  const normMerchant = merchant.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  return `${date}::${Math.abs(amount).toFixed(2)}::${normMerchant}`;
}

export function detectCsvDuplicates(
  candidates: Transaction[],
  existingTransactions: Transaction[]
): { unique: Transaction[]; duplicates: Transaction[] } {
  const existingSet = new Set(
    existingTransactions.map((tx) =>
      buildTransactionFingerprint(tx.date, tx.amount, tx.merchant)
    )
  );
  const seenInBatch = new Set<string>();
  const unique: Transaction[] = [];
  const duplicates: Transaction[] = [];

  for (const tx of candidates) {
    const fp = buildTransactionFingerprint(tx.date, tx.amount, tx.merchant);
    if (existingSet.has(fp) || seenInBatch.has(fp)) {
      duplicates.push(tx);
    } else {
      seenInBatch.add(fp);
      unique.push(tx);
    }
  }
  return { unique, duplicates };
}

export interface CsvRowValidationError {
  rowNumber: number; // 1-based data row index
  reason: string;
}

export function validateCsvPreviewRows(
  rows: string[][],
  mapping: CsvColumnMapping
): { validCount: number; errors: CsvRowValidationError[] } {
  const debitCol = mapping.debitCol ?? -1;
  const creditCol = mapping.creditCol ?? -1;
  const useSplitCols = debitCol >= 0 || creditCol >= 0;
  const errors: CsvRowValidationError[] = [];
  let validCount = 0;

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    const rawDate = row[mapping.dateCol] || '';
    const normalizedDate = parseFlexibleCsvDate(rawDate);
    if (!normalizedDate) {
      errors.push({
        rowNumber: idx + 1,
        reason: `Row ${idx + 1}: Invalid or missing date ("${rawDate || 'empty'}")`,
      });
      continue;
    }

    if (useSplitCols) {
      const debitVal = debitCol >= 0 ? parseMonetaryCell(row[debitCol]) : Number.NaN;
      const creditVal = creditCol >= 0 ? parseMonetaryCell(row[creditCol]) : Number.NaN;
      const hasDebit = !Number.isNaN(debitVal) && Math.abs(debitVal) > 0;
      const hasCredit = !Number.isNaN(creditVal) && Math.abs(creditVal) > 0;
      if (!hasDebit && !hasCredit) {
        errors.push({
          rowNumber: idx + 1,
          reason: `Row ${idx + 1}: Missing valid debit or credit amount`,
        });
        continue;
      }
    } else {
      const rawAmount = parseMonetaryCell(row[mapping.amountCol]);
      if (Number.isNaN(rawAmount) || rawAmount === 0) {
        errors.push({
          rowNumber: idx + 1,
          reason: `Row ${idx + 1}: Invalid amount ("${row[mapping.amountCol] || 'empty'}")`,
        });
        continue;
      }
    }
    validCount += 1;
  }

  return { validCount, errors };
}

export function mapCsvRowsToTransactions(
  rows: string[][],
  mapping: CsvColumnMapping,
  defaults: {
    accountId: string;
    memberId: string;
    baseCurrency: CurrencyCode;
    exchangeRates: Record<CurrencyCode, number>;
    categories: Category[];
    rules?: MerchantRule[];
  }
): Transaction[] {
  const result: Transaction[] = [];
  const catByName = new Map(defaults.categories.map((c) => [c.name.toLowerCase(), c]));
  const fallbackExp = defaults.categories.find((c) => c.type === 'expense')?.id ?? 'cat-shopping';
  const fallbackInc = defaults.categories.find((c) => c.type === 'income')?.id ?? 'cat-salary';

  const debitCol = mapping.debitCol ?? -1;
  const creditCol = mapping.creditCol ?? -1;
  const useSplitCols = debitCol >= 0 || creditCol >= 0;

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    const rawDate = row[mapping.dateCol] || '';
    const normalizedDate = parseFlexibleCsvDate(rawDate);
    if (!normalizedDate) continue;

    let absAmount: number;
    let type: TransactionType;

    if (useSplitCols) {
      const debitVal = debitCol >= 0 ? parseMonetaryCell(row[debitCol]) : Number.NaN;
      const creditVal = creditCol >= 0 ? parseMonetaryCell(row[creditCol]) : Number.NaN;
      if (!Number.isNaN(debitVal) && Math.abs(debitVal) > 0) {
        absAmount = Math.abs(debitVal);
        type = 'expense';
      } else if (!Number.isNaN(creditVal) && Math.abs(creditVal) > 0) {
        absAmount = Math.abs(creditVal);
        type = 'income';
      } else {
        continue;
      }
    } else {
      const rawAmount = parseMonetaryCell(row[mapping.amountCol]);
      if (Number.isNaN(rawAmount) || rawAmount === 0) continue;

      const rawType = (mapping.typeCol >= 0 ? row[mapping.typeCol] : '').toLowerCase();
      type = rawAmount < 0 ? 'expense' : 'income';
      if (rawType.includes('exp') || rawType.includes('debit') || rawType === 'dr') {
        type = 'expense';
      } else if (rawType.includes('inc') || rawType.includes('credit') || rawType === 'cr') {
        type = 'income';
      } else if (rawType.includes('trans')) {
        type = 'transfer';
      } else if (mapping.typeCol < 0 && rawAmount > 0) {
        type = 'expense'; // most bank CSV positive spends
      }
      absAmount = Math.abs(rawAmount);
    }
    const merchant = (mapping.merchantCol >= 0 ? row[mapping.merchantCol] : '') || 'Imported Entry';
    const catText = (mapping.categoryCol >= 0 ? row[mapping.categoryCol] : '').toLowerCase();
    const matchedCat = catByName.get(catText);
    const matchedRule =
      type !== 'transfer' && defaults.rules ? matchMerchantRule(merchant, defaults.rules) : null;

    const categoryId =
      matchedCat?.id ?? matchedRule?.categoryId ?? (type === 'income' ? fallbackInc : fallbackExp);
    const memberId = matchedRule?.memberId ?? defaults.memberId;
    const tags = Array.from(new Set(['imported', ...(matchedRule?.tags ?? [])]));

    result.push({
      id: `tx-csv-${Date.now()}-${idx}`,
      type,
      amount: absAmount,
      currency: defaults.baseCurrency,
      baseAmount: convertCurrency(
        absAmount,
        defaults.baseCurrency,
        defaults.baseCurrency,
        defaults.exchangeRates
      ),
      date: normalizedDate,
      merchant,
      categoryId,
      accountId: defaults.accountId,
      memberId,
      tags,
      note: mapping.noteCol >= 0 ? row[mapping.noteCol] || '' : '',
      status: 'cleared',
      createdAt: new Date().toISOString(),
    });
  }

  return result;
}
