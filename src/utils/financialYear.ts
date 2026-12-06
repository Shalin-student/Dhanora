import type { AppLanguage, AppState, Category } from '../types/finance';
import { localizeCategoryName } from '../i18n/localize';

export interface FinancialYearRange {
  startYear: number;
  endYear: number;
  label: string; // e.g. "FY 2026-27"
  startDate: string; // YYYY-04-01
  endDate: string; // (YYYY+1)-03-31
}

export interface TaxRelevantBucket {
  id: 'hra' | '80d' | '80c_education' | 'investments' | 'other_expenses';
  labelEn: string;
  labelGu: string;
  sectionHint: string;
  total: number;
  txCount: number;
}

export interface FinancialYearSummary {
  range: FinancialYearRange;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  savingsRate: number;
  transactionCount: number;
  incomeByCategory: Array<{ category: Category; total: number; count: number }>;
  expenseByCategory: Array<{ category: Category; total: number; count: number }>;
  taxBuckets: TaxRelevantBucket[];
  activeAnnualPremiums: number;
  activeAnnualSipCommitment: number;
}

/**
 * Resolves the Indian Financial Year (April 1 to March 31) containing a given YYYY-MM month key.
 * Example: "2026-12" -> FY 2026-27; "2026-02" -> FY 2025-26.
 */
export function getIndianFinancialYear(monthKey: string): FinancialYearRange {
  const [rawY, rawM] = String(monthKey || '2026-04').split('-').map(Number);
  const year = Number.isFinite(rawY) ? rawY : new Date().getFullYear();
  const month = Number.isFinite(rawM) ? rawM : 4;
  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return {
    startYear,
    endYear,
    label: `FY ${startYear}-${String(endYear).slice(-2)}`,
    startDate: `${startYear}-04-01`,
    endDate: `${endYear}-03-31`,
  };
}

export function buildFinancialYearRange(startYear: number): FinancialYearRange {
  const endYear = startYear + 1;
  return {
    startYear,
    endYear,
    label: `FY ${startYear}-${String(endYear).slice(-2)}`,
    startDate: `${startYear}-04-01`,
    endDate: `${endYear}-03-31`,
  };
}

function classifyTaxBucket(category: Category | undefined): TaxRelevantBucket['id'] {
  const hay = `${category?.id ?? ''} ${category?.name ?? ''}`.toLowerCase();
  if (/(rent|housing|mortgage|society|home)/.test(hay)) return 'hra';
  if (/(health|medical|pharmacy|hospital|doctor)/.test(hay)) return '80d';
  if (/(school|tuition|education|kids|college|fees)/.test(hay)) return '80c_education';
  if (/(savings|sip|invest|ppf|nps|mutual|goal|equity)/.test(hay)) return 'investments';
  return 'other_expenses';
}

export function computeFinancialYearSummary(
  state: AppState,
  fyStartYear: number,
  memberId: string = 'all'
): FinancialYearSummary {
  const range = buildFinancialYearRange(fyStartYear);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  let totalIncome = 0;
  let totalExpense = 0;
  let transactionCount = 0;

  const incTotals = new Map<string, { total: number; count: number }>();
  const expTotals = new Map<string, { total: number; count: number }>();
  const bucketMap = new Map<TaxRelevantBucket['id'], { total: number; txCount: number }>([
    ['hra', { total: 0, txCount: 0 }],
    ['80d', { total: 0, txCount: 0 }],
    ['80c_education', { total: 0, txCount: 0 }],
    ['investments', { total: 0, txCount: 0 }],
    ['other_expenses', { total: 0, txCount: 0 }],
  ]);

  for (const tx of state.transactions) {
    if (tx.date < range.startDate || tx.date > range.endDate) continue;
    if (memberId !== 'all' && tx.memberId !== memberId) continue;
    if (tx.type === 'transfer') continue;

    transactionCount += 1;
    if (tx.type === 'income') {
      totalIncome += tx.baseAmount;
      const cur = incTotals.get(tx.categoryId) ?? { total: 0, count: 0 };
      incTotals.set(tx.categoryId, { total: cur.total + tx.baseAmount, count: cur.count + 1 });
    } else if (tx.type === 'expense' || tx.type === 'refund') {
      const sign = tx.type === 'refund' ? -1 : 1;
      totalExpense += sign * tx.baseAmount;
      const cur = expTotals.get(tx.categoryId) ?? { total: 0, count: 0 };
      expTotals.set(tx.categoryId, { total: cur.total + sign * tx.baseAmount, count: cur.count + 1 });

      const bucketKey = classifyTaxBucket(catMap.get(tx.categoryId));
      const b = bucketMap.get(bucketKey)!;
      b.total += sign * tx.baseAmount;
      b.txCount += 1;
    }
  }

  totalIncome = Number(totalIncome.toFixed(2));
  totalExpense = Number(totalExpense.toFixed(2));
  const netSavings = Number((totalIncome - totalExpense).toFixed(2));
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

  const incomeByCategory = Array.from(incTotals.entries())
    .map(([catId, data]) => ({
      category:
        catMap.get(catId) ??
        ({ id: catId, name: catId, type: 'income', icon: '💰', color: '#10b981' } as Category),
      total: Number(data.total.toFixed(2)),
      count: data.count,
    }))
    .sort((a, b) => b.total - a.total);

  const expenseByCategory = Array.from(expTotals.entries())
    .map(([catId, data]) => ({
      category:
        catMap.get(catId) ??
        ({ id: catId, name: catId, type: 'expense', icon: '🧾', color: '#d97706' } as Category),
      total: Number(data.total.toFixed(2)),
      count: data.count,
    }))
    .sort((a, b) => b.total - a.total);

  const taxBuckets: TaxRelevantBucket[] = [
    {
      id: 'hra',
      labelEn: 'Housing / Rent / Home EMI',
      labelGu: 'ઘરભાડું / હાઉસિંગ / હોમ લોન',
      sectionHint: 'HRA / Sec 24(b)',
      total: Number((bucketMap.get('hra')?.total ?? 0).toFixed(2)),
      txCount: bucketMap.get('hra')?.txCount ?? 0,
    },
    {
      id: '80d',
      labelEn: 'Medical & Health Care',
      labelGu: 'આરોગ્ય અને મેડિકલ ખર્ચ',
      sectionHint: 'Sec 80D Reference',
      total: Number((bucketMap.get('80d')?.total ?? 0).toFixed(2)),
      txCount: bucketMap.get('80d')?.txCount ?? 0,
    },
    {
      id: '80c_education',
      labelEn: 'Children School & Tuition',
      labelGu: 'બાળકોની શાળા અને ટ્યુશન ફી',
      sectionHint: 'Sec 80C Tuition',
      total: Number((bucketMap.get('80c_education')?.total ?? 0).toFixed(2)),
      txCount: bucketMap.get('80c_education')?.txCount ?? 0,
    },
    {
      id: 'investments',
      labelEn: 'Goal & Investment Outflows',
      labelGu: 'બચત લક્ષ્ય અને રોકાણ પ્રવાહ',
      sectionHint: 'Sec 80C / PPF / SIP',
      total: Number((bucketMap.get('investments')?.total ?? 0).toFixed(2)),
      txCount: bucketMap.get('investments')?.txCount ?? 0,
    },
  ];

  const activeAnnualPremiums = Number(
    (state.policies ?? [])
      .filter((p) => memberId === 'all' || p.insuredMemberId === memberId)
      .reduce((sum, p) => sum + (p.annualPremium || 0), 0)
      .toFixed(2)
  );

  const activeAnnualSipCommitment = Number(
    (state.sips ?? [])
      .filter((s) => s.isActive && (memberId === 'all' || s.memberId === memberId))
      .reduce((sum, s) => sum + (s.monthlyAmount || 0) * 12, 0)
      .toFixed(2)
  );

  return {
    range,
    totalIncome,
    totalExpense,
    netSavings,
    savingsRate,
    transactionCount,
    incomeByCategory,
    expenseByCategory,
    taxBuckets,
    activeAnnualPremiums,
    activeAnnualSipCommitment,
  };
}

function escapeCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportFinancialYearCaCsv(
  summary: FinancialYearSummary,
  householdName: string,
  currency: string,
  language: AppLanguage = 'en'
): string {
  const rows: Array<Array<string | number>> = [
    ['Section', 'Item', 'Tax Reference', 'Transactions', `Amount (${currency})`],
    ['Overview', `${householdName} — ${summary.range.label} (${summary.range.startDate} to ${summary.range.endDate})`, 'ITR Working Summary', summary.transactionCount, ''],
    ['Overview', 'Total Annual Income', 'Gross Inflow', '', summary.totalIncome],
    ['Overview', 'Total Annual Expense', 'Gross Outflow', '', summary.totalExpense],
    ['Overview', 'Net Annual Savings', `${summary.savingsRate}% Savings Rate`, '', summary.netSavings],
    ['Annual Commitments', 'Active Insurance Policies (Annual Premium)', 'Sec 80C / 80D', '', summary.activeAnnualPremiums],
    ['Annual Commitments', 'Active Mutual Fund SIPs (Annualized)', 'Long-Term Wealth / ELSS', '', summary.activeAnnualSipCommitment],
  ];

  for (const b of summary.taxBuckets) {
    rows.push([
      'Tax-Relevant Category',
      language === 'gu' ? b.labelGu : b.labelEn,
      b.sectionHint,
      b.txCount,
      b.total,
    ]);
  }

  for (const inc of summary.incomeByCategory) {
    rows.push(['Income Source', localizeCategoryName(inc.category, language), 'Income', inc.count, inc.total]);
  }

  for (const exp of summary.expenseByCategory) {
    rows.push(['Expense Category', localizeCategoryName(exp.category, language), 'Expense', exp.count, exp.total]);
  }

  return rows.map((r) => r.map(escapeCell).join(',')).join('\n');
}
