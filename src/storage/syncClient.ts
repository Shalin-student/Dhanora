import type {
  AccountRole,
  ActivityEntry,
  ActivityEntityType,
  AppState,
  AuthSession,
  CurrencyCode,
  PlanTier,
  ReceiptRecord,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  computeStateDelta,
  mergeDeltaIntoState,
  type ComputedStateDelta,
  type DeltaDeletesMap,
  type DeltaEntityCollections,
  type EntryConflictRecord,
  type PackedChangesResponse,
  type TransactionSearchResult,
  type TransactionSearchSummary,
} from '../../server/edge/ledgerSyncCore.mjs';

export { computeStateDelta, mergeDeltaIntoState };
export type {
  ComputedStateDelta,
  DeltaDeletesMap,
  DeltaEntityCollections,
  EntryConflictRecord,
  PackedChangesResponse,
  TransactionSearchResult,
  TransactionSearchSummary,
};

export interface SyncClientConfig {
  serverUrl?: string;
  syncKey?: string;
  authToken?: string;
}

export interface ServerInvoice {
  id: string;
  householdId: string;
  provider: string;
  providerPaymentId?: string;
  providerOrderId?: string;
  planTier: PlanTier;
  billingCycle: 'monthly' | 'yearly';
  currency: CurrencyCode;
  amountMinor: number;
  gstNumber?: string | null;
  status: string;
  createdAt: string;
}

export interface ServerInvite {
  code: string;
  role: AccountRole;
  invitedEmail?: string | null;
  expiresAt: string;
  usedAt?: string | null;
  createdAt?: string;
}

export interface ServerSnapshotResponse {
  revision: number;
  state: AppState | null;
  updatedAt: string | null;
  activity: ActivityEntry[];
  household?: {
    id: string;
    name: string;
    planTier: PlanTier;
    planStatus: 'active' | 'trialing' | 'past_due' | 'canceled';
    trialEndsAt?: string | null;
    planExpiresAt?: string | null;
  } | null;
}

export type PushStateResponse =
  | {
      ok: true;
      conflict: false;
      revision: number;
      updatedAt: string;
      activity: ActivityEntry[];
    }
  | {
      ok: false;
      conflict: true;
      serverRevision: number;
      serverState: AppState | null;
      updatedAt: string | null;
      activity: ActivityEntry[];
    };

function buildBaseUrl(serverUrl?: string): string {
  const trimmed = (serverUrl ?? '').trim().replace(/\/+$/, '');
  return trimmed;
}

function buildHeaders(config: SyncClientConfig): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.syncKey?.trim()) {
    headers['X-Household-Sync-Key'] = config.syncKey.trim();
  }
  if (config.authToken?.trim()) {
    headers['Authorization'] = `Bearer ${config.authToken.trim()}`;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 3000
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      cache: 'no-store',
      credentials: 'include',
      ...init,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface SyncHealthDetails {
  available: boolean;
  revision?: number;
  schemaVersion?: number;
  unauthorized?: boolean;
  googleOAuthConfigured?: boolean;
}

export async function fetchSyncHealthDetails(
  config: SyncClientConfig = {}
): Promise<SyncHealthDetails> {
  if (typeof fetch === 'undefined') return { available: false };
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/health`,
      { headers: buildHeaders(config) },
      1400
    );
    if (res.status === 401) return { available: false, unauthorized: true };
    if (!res.ok) return { available: false };
    const data = (await res.json()) as {
      ok?: boolean;
      revision?: number;
      schemaVersion?: number;
      googleOAuthConfigured?: boolean;
    };
    return {
      available: Boolean(data.ok),
      revision: data.revision ?? 0,
      schemaVersion: data.schemaVersion,
      googleOAuthConfigured: Boolean(data.googleOAuthConfigured),
    };
  } catch {
    return { available: false };
  }
}

export async function checkSyncHealth(
  config: SyncClientConfig = {}
): Promise<{ available: boolean; revision?: number; unauthorized?: boolean }> {
  const details = await fetchSyncHealthDetails(config);
  if (details.unauthorized) return { available: false, unauthorized: true };
  if (!details.available) return { available: false };
  return { available: true, revision: details.revision ?? 0 };
}

export async function fetchServerState(
  config: SyncClientConfig = {}
): Promise<ServerSnapshotResponse | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/state`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerSnapshotResponse;
  } catch {
    return null;
  }
}

export async function pushServerState(
  config: SyncClientConfig,
  params: {
    baseRevision: number;
    state: AppState;
    actor?: { memberId: string; memberName: string; memberAvatar: string };
    auditEntry?: { action: string; summary: string; entityType: ActivityEntityType };
    clientId?: string;
    force?: boolean;
  }
): Promise<PushStateResponse | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/state`,
      {
        method: 'PUT',
        headers: buildHeaders(config),
        body: JSON.stringify(params),
      },
      5000
    );

    if (res.status === 409) {
      const data = (await res.json()) as {
        serverRevision: number;
        serverState: AppState | null;
        updatedAt: string | null;
        activity: ActivityEntry[];
      };
      return {
        ok: false,
        conflict: true,
        serverRevision: data.serverRevision,
        serverState: data.serverState,
        updatedAt: data.updatedAt,
        activity: data.activity ?? [],
      };
    }

    if (!res.ok) return null;
    const data = (await res.json()) as {
      revision: number;
      updatedAt: string;
      activity: ActivityEntry[];
    };
    return {
      ok: true,
      conflict: false,
      revision: data.revision,
      updatedAt: data.updatedAt,
      activity: data.activity ?? [],
    };
  } catch {
    return null;
  }
}

export async function pushServerReceipt(
  config: SyncClientConfig,
  receipt: ReceiptRecord
): Promise<boolean> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/receipts/${encodeURIComponent(receipt.id)}`,
      {
        method: 'PUT',
        headers: buildHeaders(config),
        body: JSON.stringify(receipt),
      },
      6000
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerReceipt(
  config: SyncClientConfig,
  receiptId: string
): Promise<ReceiptRecord | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/receipts/${encodeURIComponent(receiptId)}`,
      { headers: buildHeaders(config) },
      5000
    );
    if (!res.ok) return null;
    return (await res.json()) as ReceiptRecord;
  } catch {
    return null;
  }
}

export async function deleteServerReceipt(
  config: SyncClientConfig,
  receiptId: string
): Promise<boolean> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/receipts/${encodeURIComponent(receiptId)}`,
      {
        method: 'DELETE',
        headers: buildHeaders(config),
      },
      3000
    );
    return res.ok;
  } catch {
    return false;
  }
}

export function subscribeToSyncEvents(
  config: SyncClientConfig,
  onRemoteUpdate: (payload: { revision: number; clientId?: string | null; actorName?: string | null }) => void
): () => void {
  if (typeof EventSource === 'undefined' || config.syncKey?.trim()) {
    return () => {};
  }
  const base = buildBaseUrl(config.serverUrl);
  const source = new EventSource(`${base}/api/events`, { withCredentials: true });
  const listener = (evt: MessageEvent) => {
    try {
      const parsed = JSON.parse(evt.data) as {
        revision: number;
        clientId?: string | null;
        actorName?: string | null;
      };
      onRemoteUpdate(parsed);
    } catch {
      // ignore malformed SSE event
    }
  };
  source.addEventListener('state_updated', listener as EventListener);
  return () => {
    source.removeEventListener('state_updated', listener as EventListener);
    source.close();
  };
}

export interface AuthStatusResponse {
  authenticated: boolean;
  session: AuthSession | null;
  googleOAuthConfigured: boolean;
}

export async function fetchAuthStatus(
  config: SyncClientConfig = {}
): Promise<AuthStatusResponse | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/auth/me`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated?: boolean;
      session?: AuthSession | null;
      googleOAuthConfigured?: boolean;
    };
    const authenticated = Boolean(data.authenticated && data.session);
    return {
      authenticated,
      session: authenticated && data.session ? data.session : null,
      googleOAuthConfigured: Boolean(data.googleOAuthConfigured),
    };
  } catch {
    return null;
  }
}

export async function fetchCurrentAuthSession(
  config: SyncClientConfig = {}
): Promise<AuthSession | null> {
  const status = await fetchAuthStatus(config);
  return status?.session ?? null;
}

export function buildGoogleOAuthStartUrl(params: {
  serverUrl?: string;
  mode?: 'signin' | 'signup';
  inviteCode?: string;
  plan?: PlanTier;
} = {}): string {
  const base = buildBaseUrl(params.serverUrl);
  const search = new URLSearchParams();
  if (params.mode === 'signup' || params.mode === 'signin') {
    search.set('mode', params.mode);
  } else {
    search.set('mode', 'signin');
  }
  const cleanInvite = params.inviteCode?.trim();
  if (cleanInvite) {
    search.set('invite', cleanInvite);
  }
  if (params.plan === 'plus' || params.plan === 'advisor') {
    search.set('plan', params.plan);
  }
  const qs = search.toString();
  return `${base}/api/auth/google/start${qs ? `?${qs}` : ''}`;
}

export async function createServerInvite(
  config: SyncClientConfig,
  params: { role: 'partner' | 'dependent' | 'advisor'; email?: string }
): Promise<{ invite?: ServerInvite; inviteUrl?: string; error?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/invites`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (res.status === 503 || res.status === 404) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      invite?: ServerInvite;
      inviteUrl?: string;
      error?: string;
    };
    if (!res.ok) return { error: data.error || 'INVITE_FAILED' };
    return { invite: data.invite, inviteUrl: data.inviteUrl };
  } catch {
    return null;
  }
}

export async function listServerInvites(
  config: SyncClientConfig
): Promise<ServerInvite[] | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/invites`, { headers: buildHeaders(config) });
    if (!res.ok) return null;
    const data = (await res.json()) as { invites?: ServerInvite[] };
    return data.invites ?? [];
  } catch {
    return null;
  }
}

export type InviteInspectionResult =
  | {
      status: 'valid';
      invite: { code: string; householdName: string; role: AccountRole; invitedEmail?: string | null };
    }
  | { status: 'invalid' }
  | { status: 'offline' };

export async function inspectServerInviteDetailed(
  code: string,
  config: SyncClientConfig = {}
): Promise<InviteInspectionResult> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/invites/${encodeURIComponent(code.trim())}`,
      { headers: buildHeaders(config) }
    );
    if (res.status === 400 || res.status === 404 || res.status === 410) {
      return { status: 'invalid' };
    }
    if (!res.ok) return { status: 'offline' };
    const data = (await res.json()) as {
      ok?: boolean;
      invite?: { code: string; householdName: string; role: AccountRole; invitedEmail?: string | null };
    };
    if (data.invite) {
      return { status: 'valid', invite: data.invite };
    }
    return { status: 'invalid' };
  } catch {
    return { status: 'offline' };
  }
}

export async function inspectServerInvite(
  code: string,
  config: SyncClientConfig = {}
): Promise<{ code: string; householdName: string; role: AccountRole; invitedEmail?: string | null } | null> {
  const result = await inspectServerInviteDetailed(code, config);
  return result.status === 'valid' ? result.invite : null;
}

export interface AdvisorClientSummary {
  grantId: string;
  householdId: string;
  householdName: string;
  planTier: string;
  status: string;
  grantedAt: string;
  lastSyncedAt?: string | null;
}

export interface HouseholdAdvisorGrant {
  id: string;
  householdId: string;
  advisorUserId: string;
  advisorEmail: string;
  advisorName: string;
  status: string;
  grantedAt: string;
  revokedAt?: string | null;
}

export async function acceptServerInvite(
  config: SyncClientConfig,
  code: string
): Promise<{
  ok: boolean;
  householdId?: string;
  householdName?: string;
  session?: AuthSession;
  error?: string;
}> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/invites/accept`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({ code: code.trim() }),
    });
    if (!res.headers.get('content-type')?.includes('json')) {
      return { ok: false, error: 'NETWORK_ERROR' };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      householdId?: string;
      householdName?: string;
      session?: AuthSession;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      householdId: data.householdId,
      householdName: data.householdName,
      session: data.session,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'OFFLINE' };
  }
}

export async function listAdvisorClients(
  config: SyncClientConfig
): Promise<AdvisorClientSummary[] | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/advisor/clients`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { clients?: AdvisorClientSummary[] };
    return data.clients ?? [];
  } catch {
    return null;
  }
}

export async function switchAdvisorClient(
  config: SyncClientConfig,
  householdId: string
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/advisor/switch`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({ householdId }),
    });
    if (!res.headers.get('content-type')?.includes('json')) {
      return { ok: false, error: 'NETWORK_ERROR' };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      session?: AuthSession;
      error?: string;
    };
    return { ok: Boolean(res.ok && data.ok), session: data.session, error: data.error };
  } catch {
    return { ok: false, error: 'OFFLINE' };
  }
}

export async function listHouseholdGrants(
  config: SyncClientConfig
): Promise<HouseholdAdvisorGrant[] | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/household/grants`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { grants?: HouseholdAdvisorGrant[] };
    return data.grants ?? [];
  } catch {
    return null;
  }
}

export async function revokeHouseholdGrant(
  config: SyncClientConfig,
  grantId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/household/grants/${encodeURIComponent(grantId)}/revoke`,
      {
        method: 'POST',
        headers: buildHeaders(config),
        body: '{}',
      }
    );
    if (!res.ok) return { ok: false, error: 'REVOKE_FAILED' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'OFFLINE' };
  }
}

export interface ServerCheckoutPayload {
  provider: 'razorpay' | 'stripe';
  mode: 'live' | 'sandbox';
  keyId?: string;
  orderId?: string;
  sessionId?: string;
  checkoutUrl?: string;
  amountMinor: number;
  currency: 'INR' | 'USD';
  tier: 'plus' | 'advisor';
  billingCycle: 'monthly' | 'yearly';
  planName: string;
  promoCode?: string;
}

export async function createBillingCheckout(
  config: SyncClientConfig,
  params: {
    tier: 'plus' | 'advisor';
    billingCycle: 'monthly' | 'yearly';
    currency: 'INR' | 'USD';
    gstNumber?: string;
    promoCode?: string;
  }
): Promise<{
  checkout?: ServerCheckoutPayload;
  error?: string;
} | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/billing/checkout`,
      {
        method: 'POST',
        headers: buildHeaders(config),
        body: JSON.stringify(params),
      },
      6000
    );
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as { checkout?: ServerCheckoutPayload; error?: string };
    if (!res.ok) return { error: data.error || 'CHECKOUT_FAILED' };
    return { checkout: data.checkout };
  } catch {
    return null;
  }
}

export async function startServerTrial(
  config: SyncClientConfig
): Promise<{ ok: boolean; error?: string; trialEndsAt?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/trial`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: '{}',
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      household?: { trialEndsAt?: string };
    };
    if (!res.ok) return { ok: false, error: data.error || 'TRIAL_FAILED' };
    return { ok: true, trialEndsAt: data.household?.trialEndsAt };
  } catch {
    return null;
  }
}

export async function verifyRazorpayCheckout(
  config: SyncClientConfig,
  params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    tier: 'plus' | 'advisor';
    billingCycle: 'monthly' | 'yearly';
    gstNumber?: string;
  }
): Promise<{ ok: boolean; error?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/razorpay/verify`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return null;
  }
}

export async function completeSandboxCheckout(
  config: SyncClientConfig,
  params: {
    orderId?: string;
    tier: 'plus' | 'advisor';
    billingCycle: 'monthly' | 'yearly';
    currency: 'INR' | 'USD';
    gstNumber?: string;
  }
): Promise<{ ok: boolean; error?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/sandbox/complete`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (res.status === 404 || res.status === 503) return null;
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return null;
  }
}

export async function submitSandboxBillingOutcome(
  config: SyncClientConfig,
  params: {
    orderId?: string;
    outcome: 'pending' | 'failed' | 'cancelled' | 'captured';
    tier: 'plus' | 'advisor';
    billingCycle: 'monthly' | 'yearly';
    currency: 'INR' | 'USD';
    gstNumber?: string;
  }
): Promise<{
  ok: boolean;
  outcome?: string;
  status?: string;
  household?: ServerSnapshotResponse['household'];
  error?: string;
} | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/sandbox-outcome`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      outcome?: string;
      status?: string;
      household?: ServerSnapshotResponse['household'];
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      outcome: data.outcome,
      status: data.status,
      household: data.household,
      error: data.error,
    };
  } catch {
    return null;
  }
}

export async function requestBillingRefund(
  config: SyncClientConfig,
  invoiceId?: string
): Promise<{
  ok: boolean;
  alreadyRefunded?: boolean;
  refundedInvoiceId?: string;
  household?: ServerSnapshotResponse['household'];
  error?: string;
} | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/refund`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(invoiceId ? { invoiceId } : {}),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      alreadyRefunded?: boolean;
      refundedInvoiceId?: string;
      household?: ServerSnapshotResponse['household'];
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      alreadyRefunded: data.alreadyRefunded,
      refundedInvoiceId: data.refundedInvoiceId,
      household: data.household,
      error: data.error,
    };
  } catch {
    return null;
  }
}

export async function fetchBillingHistory(
  config: SyncClientConfig
): Promise<{ invoices: ServerInvoice[]; household?: ServerSnapshotResponse['household'] } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/invoices`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      invoices?: ServerInvoice[];
      household?: ServerSnapshotResponse['household'];
    };
    return { invoices: data.invoices ?? [], household: data.household };
  } catch {
    return null;
  }
}

export async function validatePromoCode(
  config: SyncClientConfig,
  params: {
    tier: 'plus' | 'advisor';
    billingCycle: 'monthly' | 'yearly';
    currency: 'INR' | 'USD';
    promoCode: string;
  }
): Promise<{
  valid: boolean;
  code?: string;
  discountPct?: number;
  finalAmountMinor?: number;
  label?: string;
  error?: string;
} | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/billing/validate-promo`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      promo?: {
        code: string;
        discountPct: number;
        finalAmountMinor: number;
        label?: string;
      };
    };
    if (!res.ok || !data.promo) return { valid: false, error: data.error || 'INVALID_PROMO_CODE' };
    return {
      valid: true,
      code: data.promo.code,
      discountPct: data.promo.discountPct,
      finalAmountMinor: data.promo.finalAmountMinor,
      label: data.promo.label,
    };
  } catch {
    return null;
  }
}

export async function requestPasswordReset(
  email: string,
  config: SyncClientConfig = {}
): Promise<{ ok: boolean; delivery?: string; error?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/auth/forgot-password`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({ email }),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as { ok?: boolean; delivery?: string; error?: string };
    return { ok: Boolean(res.ok && data.ok), delivery: data.delivery, error: data.error };
  } catch {
    return null;
  }
}

export async function confirmPasswordReset(
  params: { token: string; newPassword: string },
  config: SyncClientConfig = {}
): Promise<{ ok: boolean; error?: string } | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/auth/reset-password`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return null;
  }
}

export async function submitFeedback(
  config: SyncClientConfig,
  params: {
    category: string;
    message: string;
    pageView?: string;
    email?: string;
    name?: string;
    appVersion?: string;
  }
): Promise<{
  ok: boolean;
  id?: string;
  refCode?: string;
  redacted?: boolean;
  error?: string;
} | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(`${base}/api/feedback`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(params),
    });
    if (!res.headers.get('content-type')?.includes('json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      id?: string;
      refCode?: string;
      redacted?: boolean;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      id: data.id,
      refCode: data.refCode,
      redacted: data.redacted,
      error: data.error,
    };
  } catch {
    return null;
  }
}

export interface PushDeltaResponse {
  ok: boolean;
  revision: number;
  updatedAt: string;
  appliedCount: number;
  conflicts: EntryConflictRecord[];
  serverChanges: PackedChangesResponse;
  activity: ActivityEntry[];
  error?: string;
}

export async function pushServerDelta(
  config: SyncClientConfig,
  params: {
    baseRevision: number;
    delta: Partial<ComputedStateDelta>;
    strategy?: 'lww' | 'client-wins' | 'server-wins';
    clientUpdatedAt?: string;
    actor?: { memberId: string; memberName: string; memberAvatar: string };
    auditEntry?: { action: string; summary: string; entityType: ActivityEntityType };
    clientId?: string;
    force?: boolean;
  }
): Promise<PushDeltaResponse | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/sync/delta`,
      {
        method: 'POST',
        headers: buildHeaders(config),
        body: JSON.stringify(params),
      },
      5000
    );
    if (!res.ok) {
      if (res.headers.get('content-type')?.includes('json')) {
        const errBody = (await res.json()) as { error?: string };
        return {
          ok: false,
          revision: params.baseRevision,
          updatedAt: new Date().toISOString(),
          appliedCount: 0,
          conflicts: [],
          serverChanges: {
            sinceRevision: params.baseRevision,
            revision: params.baseRevision,
            updatedAt: null,
            upserts: {},
            deletes: {},
          },
          activity: [],
          error: errBody.error || `HTTP_${res.status}`,
        };
      }
      return null;
    }
    return (await res.json()) as PushDeltaResponse;
  } catch {
    return null;
  }
}

export async function fetchServerChanges(
  config: SyncClientConfig,
  sinceRevision: number
): Promise<(PackedChangesResponse & { ok: boolean; activity: ActivityEntry[] }) | null> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const res = await fetchWithTimeout(
      `${base}/api/sync/changes?sinceRevision=${encodeURIComponent(String(sinceRevision))}`,
      { headers: buildHeaders(config) },
      4000
    );
    if (!res.ok) return null;
    return (await res.json()) as PackedChangesResponse & { ok: boolean; activity: ActivityEntry[] };
  } catch {
    return null;
  }
}

export interface ServerTransactionQueryParams {
  q?: string;
  month?: string;
  from?: string;
  to?: string;
  type?: TransactionType | 'all';
  categoryId?: string;
  accountId?: string;
  memberId?: string;
  status?: TransactionStatus | 'all';
  minMinor?: number;
  maxMinor?: number;
  sort?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc' | 'merchant_asc';
  limit?: number;
  offset?: number;
}

export async function searchServerTransactions(
  config: SyncClientConfig,
  params: ServerTransactionQueryParams = {}
): Promise<
  | {
      ok: true;
      items: Transaction[];
      totalCount: number;
      limit: number;
      offset: number;
      hasMore: boolean;
      revision: number;
      summary: TransactionSearchSummary;
    }
  | null
> {
  try {
    const base = buildBaseUrl(config.serverUrl);
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    }
    const queryStr = qs.toString();
    const res = await fetchWithTimeout(
      `${base}/api/transactions${queryStr ? `?${queryStr}` : ''}`,
      { headers: buildHeaders(config) },
      4000
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      ok: true;
      items: Transaction[];
      totalCount: number;
      limit: number;
      offset: number;
      hasMore: boolean;
      revision: number;
      summary: TransactionSearchSummary;
    };
  } catch {
    return null;
  }
}
