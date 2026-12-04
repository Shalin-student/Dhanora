import type { AppSettings, AppState, CurrencyCode, PlanTier } from '../types/finance';

export const FREE_TIER_LIMITS = {
  maxMembers: 4,
  maxGoals: 3,
} as const;

function parseBoundaryTimestamp(iso?: string | null): number {
  if (!iso || typeof iso !== 'string') return Number.NaN;
  const trimmed = iso.trim();
  if (!trimmed) return Number.NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T23:59:59.999Z`);
  }
  return Date.parse(trimmed);
}

export function isTrialExpired(
  settings?: Pick<AppSettings, 'planTier' | 'trialEndsAt'> & { planExpiresAt?: string | null },
  nowMs: number = Date.now()
): boolean {
  const tier = settings?.planTier ?? 'free';
  if (tier === 'free') return false;
  const paidEnd = parseBoundaryTimestamp(settings?.planExpiresAt);
  if (Number.isFinite(paidEnd) && paidEnd >= nowMs) {
    return false;
  }
  const trialEnd = parseBoundaryTimestamp(settings?.trialEndsAt);
  if (!Number.isFinite(trialEnd)) return false;
  return trialEnd < nowMs;
}

export function getEffectivePlanTier(
  settings?: Pick<AppSettings, 'planTier' | 'trialEndsAt'> & { planExpiresAt?: string | null },
  nowMs: number = Date.now()
): PlanTier {
  const tier = settings?.planTier ?? 'free';
  if (tier === 'free') return 'free';
  if (isTrialExpired(settings, nowMs)) {
    return 'free';
  }
  return tier;
}

export function canCreateGoal(state: AppState): {
  allowed: boolean;
  tier: PlanTier;
  current: number;
  limit: number | null;
} {
  const tier = getEffectivePlanTier(state.settings);
  const current = state.goals.length;
  if (tier === 'plus' || tier === 'advisor') {
    return { allowed: true, tier, current, limit: null };
  }
  return {
    allowed: current < FREE_TIER_LIMITS.maxGoals,
    tier,
    current,
    limit: FREE_TIER_LIMITS.maxGoals,
  };
}

export function canCreateMember(state: AppState): {
  allowed: boolean;
  tier: PlanTier;
  current: number;
  limit: number | null;
} {
  const tier = getEffectivePlanTier(state.settings);
  const current = state.members.filter((m) => m.role !== 'shared').length;
  if (tier === 'plus' || tier === 'advisor') {
    return { allowed: true, tier, current, limit: null };
  }
  return {
    allowed: current < FREE_TIER_LIMITS.maxMembers,
    tier,
    current,
    limit: FREE_TIER_LIMITS.maxMembers,
  };
}

export function formatInvoiceMinorAmount(amountMinor: number, currency: CurrencyCode | string): string {
  const major = amountMinor / 100;
  if (currency === 'INR') {
    return `₹${major.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
  return `$${major.toLocaleString('en-US', {
    minimumFractionDigits: major % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
