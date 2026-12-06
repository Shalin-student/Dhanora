import type { AppLanguage, PlanTier } from '../types/finance';

export const CLIENT_PLAN_CATALOG = {
  plus: {
    tier: 'plus' as const,
    name: 'Family Plus',
    INR: { monthly: 100, yearly: 100 },
    USD: { monthly: 250, yearly: 1500 },
  },
  advisor: {
    tier: 'advisor' as const,
    name: 'Advisor Practice',
    INR: { monthly: 200, yearly: 200 },
    USD: { monthly: 800, yearly: 7900 },
  },
};

export function computeDerivedSavingsPct(monthlyMinor: number, yearlyMinor: number): number {
  if (!Number.isFinite(monthlyMinor) || !Number.isFinite(yearlyMinor) || monthlyMinor <= 0) {
    return 0;
  }
  const annualAtMonthlyRate = monthlyMinor * 12;
  // Flat promotional prices (yearly === monthly) do not advertise a derived bundle savings percentage
  if (yearlyMinor <= monthlyMinor || yearlyMinor >= annualAtMonthlyRate) {
    return 0;
  }
  return Math.round(((annualAtMonthlyRate - yearlyMinor) / annualAtMonthlyRate) * 100);
}

export function getCatalogPlanMinor(
  tier: PlanTier,
  currency: 'INR' | 'USD',
  billingCycle: 'monthly' | 'yearly'
): number {
  if (tier === 'free') return 0;
  return CLIENT_PLAN_CATALOG[tier][currency][billingCycle];
}

export function getTierDerivedSavingsPct(
  tier: PlanTier,
  currency: 'INR' | 'USD'
): number {
  if (tier === 'free') return 0;
  const entry = CLIENT_PLAN_CATALOG[tier][currency];
  return computeDerivedSavingsPct(entry.monthly, entry.yearly);
}

export function getBillingDisclosure(
  tier: PlanTier,
  billingCycle: 'monthly' | 'yearly',
  language: AppLanguage
): {
  trialDays: number;
  trialSummary: string;
  renewalRule: string;
  refundPolicy: string;
} {
  const isGu = language === 'gu';
  if (tier === 'free') {
    return {
      trialDays: 0,
      trialSummary: isGu
        ? 'આજીવન ₹0 / ક્યારેય કાર્ડ જરૂરી નથી.'
        : 'Always free — no card required today or on renewal.',
      renewalRule: isGu
        ? 'તમે ગમે ત્યારે તમારો સંપૂર્ણ JSON અને CSV ડેટા નિકાસ કરી શકો છો.'
        : 'Export your complete JSON and CSV ledger anytime.',
      refundPolicy: isGu ? 'કોઈ ચુકવણી લાગુ પડતી નથી.' : 'No charges apply.',
    };
  }
  const cycleLabel =
    billingCycle === 'yearly'
      ? isGu
        ? 'વાર્ષિક અવધિ પછી'
        : 'after the yearly period'
      : isGu
        ? 'માસિક અવધિ પછી'
        : 'after the monthly period';

  return {
    trialDays: tier === 'plus' ? 30 : 0,
    trialSummary:
      tier === 'plus'
        ? isGu
          ? 'આજે ₹0 (30-દિવસની મફત અજમાયશ). અજમાયશ પછી જાતે જ નવીકરણ.'
          : 'Due today with free trial: 0 (30-day Family Plus trial included).'
        : isGu
          ? 'આજે પસંદ કરેલ પ્લાન મુજબ ચુકવણી.'
          : 'Charged once on explicit checkout confirmation.',
    renewalRule: isGu
      ? `પૂર્વ મંજૂરી કે ઓટો-ડેબિટ વિના ક્યારેય આપોઆપ ચાર્જ કપાશે નહીં (${cycleLabel}).`
      : `Manual renewal only — zero surprise auto-debit ${cycleLabel}.`,
    refundPolicy: isGu
      ? 'દરેક ચુકવણી પર 7-દિવસમાં 100% રિફંડ. રિફંડ પછી તમામ ડેટા અને નિકાસ સુરક્ષિત રહે છે.'
      : '7-day no-questions-asked full refund; downgrades keep 100% of your household data & exports.',
  };
}
