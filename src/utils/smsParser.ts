import type { CurrencyCode, TransactionType } from '../types/finance';
import { parseFlexibleCsvDate } from './csv';

export interface ParsedSmsTransaction {
  amount: number;
  currency: CurrencyCode;
  type: TransactionType;
  merchant: string;
  date?: string;
  accountLast4?: string;
  reference?: string;
}

const CREDIT_PATTERN =
  /\b(credited|received|deposited|refund(?:ed)?|cashback|salary|cr\b|added to|reversed)\b/i;
const DEBIT_PATTERN =
  /\b(debited|spent|paid|sent|withdrawn|purchase|charged|dr\b|deducted|transferred|payment of|txn of)\b/i;

function cleanMerchantCandidate(raw: string): string {
  const cleaned = raw
    .replace(/\b(?:via|using|through|on|ref(?:\s*no\.?)?|utr|upi\s*ref|bal(?:ance)?|avl\s*bal|not\s*you)\b.*$/i, '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/^[-–—:.\s]+|[-–—:.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // If it's a UPI VPA like zomato@okaxis or merchant.pay@icici, extract clean readable merchant name
  if (cleaned.includes('@') && !cleaned.includes(' ')) {
    const handle = cleaned.split('@')[0].replace(/[._-]+/g, ' ').trim();
    if (handle.length >= 2) {
      return handle
        .split(' ')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join(' ');
    }
  }
  return cleaned.slice(0, 64);
}

/**
 * 100% offline parser for Indian bank & UPI transaction SMS/notifications
 * (HDFC, ICICI, SBI, Axis, Kotak, GPay, PhonePe, Paytm, credit cards).
 */
export function parseIndianFinanceSms(rawText: string): ParsedSmsTransaction | null {
  const text = String(rawText ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < 8) return null;

  // 1. Extract monetary amount & currency
  const amountMatch =
    /(?:(?<cur>rs\.?|inr|₹|\$|usd)\s*(?<amt>[0-9][0-9,]*(?:\.[0-9]{1,2})?))|(?:(?<amt2>[0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?<cur2>rs\.?|inr|₹|usd))/i.exec(
      text
    );
  const rawAmt = amountMatch?.groups?.amt ?? amountMatch?.groups?.amt2;
  const rawCur = (amountMatch?.groups?.cur ?? amountMatch?.groups?.cur2 ?? 'INR').toLowerCase();
  const amount = rawAmt ? parseFloat(rawAmt.replace(/,/g, '')) : Number.NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const currency: CurrencyCode = rawCur === '$' || rawCur === 'usd' ? 'USD' : 'INR';

  // 2. Determine debit (expense) vs credit (income)
  const isCredit = CREDIT_PATTERN.test(text);
  const isDebit = DEBIT_PATTERN.test(text);
  let type: TransactionType = 'expense';
  if (isCredit && !isDebit) {
    type = 'income';
  } else if (isCredit && isDebit) {
    // Whichever keyword appears earlier in the sentence usually defines the primary action
    const creditIdx = text.search(CREDIT_PATTERN);
    const debitIdx = text.search(DEBIT_PATTERN);
    type = creditIdx >= 0 && (debitIdx < 0 || creditIdx < debitIdx) ? 'income' : 'expense';
  }

  // 3. Extract optional date
  let date: string | undefined;
  const datePatterns = [
    /\b(\d{4}-\d{2}-\d{2})\b/,
    /\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/,
    /\b(\d{1,2}[\s-](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[\s-]\d{2,4})\b/i,
  ];
  for (const pat of datePatterns) {
    const m = pat.exec(text);
    if (m?.[1]) {
      const parsed = parseFlexibleCsvDate(m[1]);
      if (parsed) {
        date = parsed;
        break;
      }
    }
  }

  // 4. Extract account / card last 4 digits
  const accMatch = /(?:a\/c|acct|account|card|xx+|x{2,}|\*{2,})\s*(?:no\.?\s*)?(?:xx+|\*+)?(\d{4})\b/i.exec(
    text
  );
  const accountLast4 = accMatch?.[1];

  // 5. Extract UPI / UTR reference number
  const refMatch = /(?:upi\s*ref(?:\s*no\.?)?|utr(?:\s*no\.?)?|ref(?:\s*no\.?)?)[:\s#-]*([A-Za-z0-9]{6,22})/i.exec(
    text
  );
  const reference = refMatch?.[1];

  // 6. Extract merchant / payee
  let merchant = '';
  const merchantPatterns = [
    /\b(?:paid\s+to|sent\s+to|transferred\s+to|to\s+vpa|to)\s+([A-Za-z0-9@&'._\-\s]{2,55}?)(?=\s+(?:via|on|ref|utr|upi|from|at|bal|avl|for|not\b)|[.,;](?:\s|$)|$)/i,
    /\b(?:at|@)\s+([A-Za-z0-9&'._\-\s]{2,55}?)(?=\s+(?:on|via|ref|utr|using|for|bal|avl|not\b)|[.,;](?:\s|$)|$)/i,
    /\b(?:from)\s+([A-Za-z0-9@&'._\-\s]{2,55}?)(?=\s+(?:via|on|ref|utr|to|into|in\s+a\/c|bal|avl)|[.,;](?:\s|$)|$)/i,
    /\binfo[:\s]+(?:upi\/[^/]+\/|neft\/[^/]+\/|imps\/[^/]+\/)?([A-Za-z0-9@&'._\-\s]{2,55}?)(?=[/;]|[,.;](?:\s|$)|$)/i,
  ];

  for (const pat of merchantPatterns) {
    const m = pat.exec(text);
    if (m?.[1]) {
      const candidate = cleanMerchantCandidate(m[1]);
      if (
        candidate.length >= 2 &&
        !/^(?:a\/c|acct|account|bank|card|your|my|upi|inr|rs|xx\d+|\d+)$/i.test(candidate)
      ) {
        merchant = candidate;
        break;
      }
    }
  }

  if (!merchant) {
    merchant = type === 'income' ? 'Bank Credit' : 'UPI / Card Payment';
  }

  return {
    amount,
    currency,
    type,
    merchant,
    date,
    accountLast4,
    reference,
  };
}
