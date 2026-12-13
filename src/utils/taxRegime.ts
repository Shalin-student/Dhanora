export interface TaxRegimeInput {
  annualGrossIncome: number;
  deduction80C: number; // max 150,000
  deduction80D: number; // health insurance up to 100,000
  hraExemption: number;
  homeLoanInterest24B: number; // up to 200,000
  nps80CCD1B: number; // up to 50,000
  isSalaried?: boolean;
}

export interface TaxRegimeComparison {
  newRegimeTaxableIncome: number;
  newRegimeTax: number; // incl. 4% cess
  oldRegimeTaxableIncome: number;
  oldRegimeTax: number; // incl. 4% cess
  recommended: 'new' | 'old' | 'equal';
  savings: number;
  effectiveNewRatePct: number;
  effectiveOldRatePct: number;
}

function applySlabs(income: number, slabs: Array<[number, number]>): number {
  const remaining = Math.max(0, income);
  let prevCap = 0;
  let tax = 0;
  for (const [cap, rate] of slabs) {
    if (remaining <= prevCap) break;
    const taxableSlice = Math.min(remaining, cap) - prevCap;
    if (taxableSlice > 0) {
      tax += taxableSlice * rate;
    }
    prevCap = cap;
  }
  return tax;
}

/**
 * Compares Indian FY 2026-27 New Tax Regime (Sec 87A rebate up to ₹12L taxable)
 * vs Old Tax Regime (80C, 80D, HRA, 24b, 80CCD(1B) deductions + Sec 87A up to ₹5L).
 */
export function compareIndianTaxRegimes(input: TaxRegimeInput): TaxRegimeComparison {
  const gross = Math.max(0, input.annualGrossIncome || 0);
  const salaried = input.isSalaried !== false;

  const newStdDed = salaried ? Math.min(gross, 75000) : 0;
  const newTaxable = Math.max(0, gross - newStdDed);
  let newBaseTax = applySlabs(newTaxable, [
    [400000, 0],
    [800000, 0.05],
    [1200000, 0.1],
    [1600000, 0.15],
    [2000000, 0.2],
    [2400000, 0.25],
    [Infinity, 0.3],
  ]);
  if (newTaxable <= 1200000) {
    newBaseTax = 0;
  } else if (salaried && newTaxable > 1200000 && newTaxable < 1275000) {
    newBaseTax = Math.min(newBaseTax, newTaxable - 1200000);
  }
  const newRegimeTax = Math.round(newBaseTax * 1.04);

  const oldStdDed = salaried ? Math.min(gross, 50000) : 0;
  const cappedDeductions =
    oldStdDed +
    Math.min(150000, Math.max(0, input.deduction80C || 0)) +
    Math.min(100000, Math.max(0, input.deduction80D || 0)) +
    Math.max(0, input.hraExemption || 0) +
    Math.min(200000, Math.max(0, input.homeLoanInterest24B || 0)) +
    Math.min(50000, Math.max(0, input.nps80CCD1B || 0));

  const oldTaxable = Math.max(0, gross - cappedDeductions);
  let oldBaseTax = applySlabs(oldTaxable, [
    [250000, 0],
    [500000, 0.05],
    [1000000, 0.2],
    [Infinity, 0.3],
  ]);
  if (oldTaxable <= 500000) {
    oldBaseTax = 0;
  }
  const oldRegimeTax = Math.round(oldBaseTax * 1.04);

  const diff = oldRegimeTax - newRegimeTax;
  const recommended: 'new' | 'old' | 'equal' =
    Math.abs(diff) < 100 ? 'equal' : diff > 0 ? 'new' : 'old';

  return {
    newRegimeTaxableIncome: Math.round(newTaxable),
    newRegimeTax,
    oldRegimeTaxableIncome: Math.round(oldTaxable),
    oldRegimeTax,
    recommended,
    savings: Math.abs(diff),
    effectiveNewRatePct: gross > 0 ? Number(((newRegimeTax / gross) * 100).toFixed(1)) : 0,
    effectiveOldRatePct: gross > 0 ? Number(((oldRegimeTax / gross) * 100).toFixed(1)) : 0,
  };
}
