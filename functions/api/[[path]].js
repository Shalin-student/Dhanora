import {
  computePlanExpiryIso,
  createGatewayCheckout,
  createGatewayRefund,
  getPlanPriceMinor,
  isLiveChargesExplicitlyApproved,
  resolvePromoDiscount,
  safeHexEqual,
  sha256Hex,
  verifyRazorpayPaymentSignatureWeb,
  verifyRazorpayWebhookSignatureWeb,
  verifyStripeWebhookSignatureWeb,
} from '../../server/edge/billingCore.mjs';
import { createD1Store, ensureD1Schema } from '../../server/edge/d1Store.mjs';
import {
  buildFeedbackAlertEmail,
  buildInviteEmail,
  buildPasswordResetEmail,
  buildReceiptEmail,
  sendTransactionalEmail,
} from '../../server/edge/emailCore.mjs';
import {
  buildGoogleAuthorizeUrl,
  buildGoogleState,
  exchangeGoogleCode,
  extractGoogleStateNonce,
  verifyGoogleState,
} from '../../server/edge/oauthCore.mjs';
import {
  NORMALIZED_SCHEMA_VERSION,
  guardDeltaForRole,
  sanitizeChangesForRole,
  validateDeltaPayload,
} from '../../server/edge/ledgerSyncCore.mjs';
import {
  createMetricsCollector,
  emitStructuredLog,
  forwardToSentryEnvelope,
  resolveRequestId,
} from '../../server/edge/observability.mjs';
import {
  mergeDependentStateUpdate,
  sanitizeStateForRole,
  validateStatePayload,
} from '../../server/edge/stateGuard.mjs';

const SESSION_COOKIE_NAME = 'hl_session';
const OAUTH_NONCE_COOKIE_NAME = 'hl_oauth_nonce';
const rateBuckets = new Map();
const telemetryDedup = new Map();
const edgeMetrics = createMetricsCollector('d1');

function checkRateLimit(key, maxRequests = 60, windowMs = 60_000, disabled = false) {
  if (disabled) return true;
  const now = Date.now();
  if (rateBuckets.size > 1000) {
    for (const [k, b] of rateBuckets.entries()) {
      if (b.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= maxRequests;
}

/**
 * Distributed edge rate limiter:
 * 1) Uses Cloudflare native Rate Limiting binding (`env.AUTH_RATE_LIMITER`) when attached
 * 2) Otherwise uses Cloudflare KV namespace (`env.RATE_LIMIT_KV`) fixed-window counter
 * 3) Falls back to local isolate Map for dev/tests
 */
async function checkDistributedRateLimit(env, key, maxRequests = 60, windowMs = 60_000, disabled = false) {
  if (disabled) return true;
  if (env?.AUTH_RATE_LIMITER && typeof env.AUTH_RATE_LIMITER.limit === 'function') {
    try {
      const outcome = await env.AUTH_RATE_LIMITER.limit({ key });
      return Boolean(outcome?.success);
    } catch {
      // Fall through to KV / memory fallback if binding throws transiently
    }
  }
  if (
    env?.RATE_LIMIT_KV &&
    typeof env.RATE_LIMIT_KV.get === 'function' &&
    typeof env.RATE_LIMIT_KV.put === 'function'
  ) {
    try {
      const windowBucket = Math.floor(Date.now() / windowMs);
      const kvKey = `rl:${key}:${windowBucket}`;
      const currentRaw = await env.RATE_LIMIT_KV.get(kvKey);
      const nextCount = (Number(currentRaw) || 0) + 1;
      const ttlSeconds = Math.max(60, Math.ceil((windowMs / 1000) * 2));
      await env.RATE_LIMIT_KV.put(kvKey, String(nextCount), { expirationTtl: ttlSeconds });
      return nextCount <= maxRequests;
    } catch {
      // Fall through to isolate Map fallback
    }
  }
  return checkRateLimit(key, maxRequests, windowMs, false);
}

/**
 * Strips raw session tokens from JSON API responses so browser JS never holds a copy;
 * authentication travels exclusively via the HttpOnly `hl_session` cookie.
 */
function sanitizeSessionForJson(session) {
  if (!session || typeof session !== 'object') return session;
  return { ...session, token: '' };
}

function parseCookies(request) {
  const header = request.headers.get('cookie');
  if (!header) return {};
  const map = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) map[key] = val;
  }
  return map;
}

function isHttpsRequest(request) {
  try {
    const proto = String(request.headers.get('x-forwarded-proto') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return proto === 'https' || new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

function formatSessionCookie(request, token, maxAgeSeconds = 14 * 86400) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(request)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function formatOAuthNonceCookie(request, nonce, maxAgeSeconds = 600) {
  const parts = [
    `${OAUTH_NONCE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/auth/google',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(request)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function isAllowedTelemetryOrigin(request, env) {
  const originHeader = request.headers.get('origin');
  if (!originHeader) return true;
  const reqOrigin = new URL(request.url).origin;
  const appOrigin = resolveRequestOrigin(request, env);
  if (originHeader === reqOrigin || originHeader === appOrigin) return true;
  if (env.CORS_ALLOWED_ORIGINS) {
    const allowed = String(env.CORS_ALLOWED_ORIGINS)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes(originHeader)) return true;
  }
  return false;
}

function shouldForwardTelemetrySignature(signature, windowMs = 30_000) {
  const now = Date.now();
  if (telemetryDedup.size > 500) {
    for (const [k, exp] of telemetryDedup.entries()) {
      if (exp <= now) telemetryDedup.delete(k);
    }
  }
  const existing = telemetryDedup.get(signature);
  if (existing && existing > now) return false;
  telemetryDedup.set(signature, now + windowMs);
  return true;
}

function resolveRequestOrigin(request, env) {
  if (env.APP_BASE_URL && String(env.APP_BASE_URL).trim()) {
    return String(env.APP_BASE_URL).trim().replace(/\/+$/, '');
  }
  return new URL(request.url).origin.replace(/\/+$/, '');
}

function getGoogleOAuthConfig(env) {
  const clientId = String(env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || '').trim();
  const isStrictProd = env?.NODE_ENV === 'production';
  const stateSecret = isStrictProd
    ? String(env.SESSION_HMAC_SECRET || '').trim()
    : String(env.SESSION_HMAC_SECRET || clientSecret || '').trim();
  return {
    configured: Boolean(clientId && clientSecret && stateSecret),
    clientId,
    clientSecret,
    stateSecret,
  };
}

function redirectResponse(request, env, location, extraHeaders = {}) {
  return new Response(null, {
    status: 302,
    headers: buildSecurityHeaders(request, env, {
      Location: location,
      'Cache-Control': 'no-store',
      ...extraHeaders,
    }),
  });
}

function buildSecurityHeaders(request, env, extra = {}) {
  const origin = new URL(request.url).origin;
  const allowedOrigin = env.CORS_ALLOWED_ORIGINS || origin;
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, X-Household-Sync-Key, X-Operator-Key, X-Request-Id',
    'Access-Control-Expose-Headers': 'X-Request-Id',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
  });
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item !== undefined) headers.append(k, item);
      }
    } else {
      headers.set(k, v);
    }
  }
  return headers;
}

function jsonResponse(request, env, statusCode, payload, extraHeaders = {}) {
  const headers = buildSecurityHeaders(request, env, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(payload), { status: statusCode, headers });
}

async function readRawBodyLimited(request, maxBytes = 6 * 1024 * 1024) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw Object.assign(new Error('Payload too large'), { statusCode: 413 });
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw Object.assign(new Error('Payload too large'), { statusCode: 413 });
  }
  return text;
}

async function readJsonBody(request, maxBytes = 6 * 1024 * 1024) {
  const text = await readRawBodyLimited(request, maxBytes);
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { statusCode: 400 });
  }
}

function extractSessionToken(request) {
  const authHeader = request.headers.get('authorization');
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(request);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function allowSandboxBilling(env) {
  return env.ALLOW_TEST_BILLING === 'true';
}

export async function onRequest(context) {
  const reqStartedMs = performance.now();
  const { request, env } = context;
  const requestId = resolveRequestId(request.headers.get('x-request-id'));
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  const finalizeResponse = (resp) => {
    resp.headers.set('X-Request-Id', requestId);
    const durationMs = Number((performance.now() - reqStartedMs).toFixed(2));
    const status = resp.status || 200;
    edgeMetrics.recordRequest({
      requestId,
      method,
      path: pathname,
      status,
      durationMs,
    });
    emitStructuredLog(
      {
        level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        engine: 'd1',
        environment: env?.ENVIRONMENT || env?.NODE_ENV || 'production',
        requestId,
        method,
        path: pathname,
        status,
        durationMs,
      },
      env || {}
    );
    return resp;
  };

  const innerResp = await handleEdgeRequest(context, requestId);
  return finalizeResponse(innerResp);
}

async function handleEdgeRequest(context, requestId) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildSecurityHeaders(request, env) });
  }

  // On Cloudflare Edge, SSE returns 204 so EventSource stops without reconnect loops;
  // state stays consistent via debounced PUT /api/state and window focus sync.
  if (method === 'GET' && pathname === '/api/events') {
    return new Response(null, { status: 204, headers: buildSecurityHeaders(request, env) });
  }

  if (!env?.DB) {
    return jsonResponse(request, env, 503, {
      error: 'D1_NOT_CONFIGURED',
      message: 'Bind a Cloudflare D1 database named DB in Pages Settings -> Bindings.',
    });
  }

  await ensureD1Schema(env.DB);
  const store = createD1Store(env.DB);

  const clientIp = String(request.headers.get('cf-connecting-ip') || 'edge').trim();
  const disableRateLimit = env.DISABLE_RATE_LIMIT === 'true';
  const syncKey = env.HEARTHLEDGER_SYNC_KEY || '';
  const requireAuthForSync = env.REQUIRE_AUTH_FOR_SYNC !== 'false';
  const scheduleBg = async (promise) => {
    if (typeof context?.waitUntil === 'function') {
      context.waitUntil(promise);
    } else {
      await promise;
    }
  };

  async function resolveSession() {
    const token = extractSessionToken(request);
    if (!token) return null;
    const row = await store.getSessionByToken(token);
    if (!row) return null;
    const isCrossHousehold = Boolean(row.homeHouseholdId && row.householdId !== row.homeHouseholdId);
    return {
      ...row,
      role: isCrossHousehold ? 'advisor' : row.role,
      isCrossHousehold,
      token,
    };
  }

  async function resolveDataTenant() {
    const session = await resolveSession();
    if (session) {
      if (
        (session.role === 'advisor' || session.isCrossHousehold) &&
        !(await store.hasActiveAdvisorGrant(session.householdId, session.userId))
      ) {
        return { ok: false, statusCode: 403, error: 'GRANT_REVOKED' };
      }
      return {
        ok: true,
        session,
        householdId: session.householdId,
        role: session.isCrossHousehold ? 'advisor' : session.role,
      };
    }
    if (requireAuthForSync) {
      return { ok: false, statusCode: 401, error: 'AUTH_REQUIRED' };
    }
    if (syncKey) {
      const header = request.headers.get('x-household-sync-key');
      if (header !== syncKey) {
        return { ok: false, statusCode: 401, error: 'UNAUTHORIZED' };
      }
    }
    return { ok: true, session: null, householdId: 'default', role: 'admin' };
  }

  try {
    // 1. Webhooks (verify exact raw body BEFORE JSON.parse)
    if (method === 'POST' && pathname === '/api/webhooks/razorpay') {
      const rawBody = await readRawBodyLimited(request, 512 * 1024);
      const signature = request.headers.get('x-razorpay-signature');
      const secret = env.RAZORPAY_WEBHOOK_SECRET || '';
      const valid = await verifyRazorpayWebhookSignatureWeb({ rawBody, signature, secret });
      if (!valid) {
        return jsonResponse(request, env, 401, { error: 'INVALID_WEBHOOK_SIGNATURE' });
      }
      const event = JSON.parse(rawBody || '{}');
      const payment = event?.payload?.payment?.entity;
      const notes = payment?.notes || event?.payload?.order?.entity?.notes || {};
      const householdId = notes.householdId;
      const tier = notes.tier === 'advisor' ? 'advisor' : 'plus';
      const billingCycle = notes.billingCycle === 'monthly' ? 'monthly' : 'yearly';
      if (householdId && (event.event === 'payment.captured' || event.event === 'order.paid')) {
        const pendingOrder = payment?.order_id ? await store.getPendingOrder(payment.order_id) : null;
        const paidAmount = Number(payment?.amount || 0);
        if (pendingOrder && pendingOrder.householdId !== householdId) {
          return jsonResponse(request, env, 403, { error: 'ORDER_HOUSEHOLD_MISMATCH' });
        }
        if (pendingOrder && paidAmount > 0 && paidAmount < Number(pendingOrder.amountMinor || 0)) {
          return jsonResponse(request, env, 400, { error: 'ORDER_AMOUNT_MISMATCH' });
        }
        const effectiveTier = pendingOrder ? pendingOrder.planTier : tier;
        const effectiveCycle = pendingOrder ? pendingOrder.billingCycle : billingCycle;
        const currentHh = await store.getHousehold(householdId);
        const expiresAt = computePlanExpiryIso(effectiveCycle, currentHh?.planExpiresAt);
        await store.updateHouseholdBilling(householdId, {
          planTier: effectiveTier,
          planStatus: 'active',
          billingCycle: effectiveCycle,
          planExpiresAt: expiresAt,
          billingProvider: 'razorpay',
        });
        await store.recordInvoice({
          householdId,
          provider: 'razorpay',
          providerPaymentId: payment?.id,
          providerOrderId: payment?.order_id,
          planTier: effectiveTier,
          billingCycle: effectiveCycle,
          currency: payment?.currency || 'INR',
          amountMinor: paidAmount,
          gstNumber: notes.gstNumber || null,
          status: 'paid',
        });
      } else if (householdId && event.event === 'payment.failed') {
        await store.recordInvoiceOutcome({
          householdId,
          provider: 'razorpay',
          providerPaymentId: payment?.id || (payment?.order_id ? `pay_fail_${payment.order_id}` : null),
          providerOrderId: payment?.order_id ?? null,
          planTier: tier,
          billingCycle,
          currency: payment?.currency || 'INR',
          amountMinor: Number(payment?.amount || 0),
          gstNumber: notes.gstNumber || null,
          status: 'failed',
        });
      } else if (householdId && event.event === 'refund.processed') {
        await store.refundHouseholdPayment(householdId, null, { skipWindowCheck: true });
      }
      return jsonResponse(request, env, 200, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/webhooks/stripe') {
      const rawBody = await readRawBodyLimited(request, 512 * 1024);
      const sigHeader = request.headers.get('stripe-signature');
      const secret = env.STRIPE_WEBHOOK_SECRET || '';
      const valid = await verifyStripeWebhookSignatureWeb({
        rawBody,
        signatureHeader: sigHeader,
        secret,
      });
      if (!valid) {
        return jsonResponse(request, env, 401, { error: 'INVALID_WEBHOOK_SIGNATURE' });
      }
      const event = JSON.parse(rawBody || '{}');
      const obj = event?.data?.object || {};
      const householdId = obj.client_reference_id || obj.metadata?.householdId;
      const tier = obj.metadata?.tier === 'advisor' ? 'advisor' : 'plus';
      const billingCycle = obj.metadata?.billingCycle === 'monthly' ? 'monthly' : 'yearly';

      if (householdId && event.type === 'checkout.session.completed') {
        if (obj.payment_status && obj.payment_status !== 'paid') {
          return jsonResponse(request, env, 200, { ok: true, ignored: 'payment_not_settled' });
        }
        const currentHh = await store.getHousehold(householdId);
        const expiresAt = computePlanExpiryIso(billingCycle, currentHh?.planExpiresAt);
        await store.updateHouseholdBilling(householdId, {
          planTier: tier,
          planStatus: 'active',
          billingCycle,
          planExpiresAt: expiresAt,
          billingProvider: 'stripe',
        });
        await store.recordInvoice({
          householdId,
          provider: 'stripe',
          providerPaymentId: obj.payment_intent || obj.id,
          providerOrderId: obj.id,
          planTier: tier,
          billingCycle,
          currency: String(obj.currency || 'USD').toUpperCase(),
          amountMinor: Number(obj.amount_total || 0),
          status: 'paid',
        });
      } else if (householdId && event.type === 'customer.subscription.deleted') {
        await store.updateHouseholdBilling(householdId, {
          planTier: 'free',
          planStatus: 'canceled',
        });
      } else if (householdId && event.type === 'charge.refunded') {
        await store.refundHouseholdPayment(householdId, null, { skipWindowCheck: true });
      } else if (householdId && event.type === 'payment_intent.payment_failed') {
        await store.recordInvoiceOutcome({
          householdId,
          provider: 'stripe',
          providerPaymentId: obj.id || null,
          providerOrderId: obj.id || null,
          planTier: tier,
          billingCycle,
          currency: String(obj.currency || 'USD').toUpperCase(),
          amountMinor: Number(obj.amount || 0),
          status: 'failed',
        });
      }
      return jsonResponse(request, env, 200, { ok: true });
    }

    // 2. Health
    if (method === 'GET' && pathname === '/api/health') {
      const session = await resolveSession();
      if (!session && syncKey && request.headers.get('x-household-sync-key') !== syncKey) {
        return jsonResponse(request, env, 401, { error: 'UNAUTHORIZED' });
      }
      const hhId = session?.householdId || 'default';
      const meta = await store.getHouseholdRevisionMeta(hhId);
      return jsonResponse(request, env, 200, {
        ok: true,
        status: 'healthy',
        engine: 'd1',
        storage: 'd1',
        schemaVersion: NORMALIZED_SCHEMA_VERSION,
        liveChargesAllowed: isLiveChargesExplicitlyApproved(env),
        revision: meta.revision,
        updatedAt: meta.updatedAt,
        authenticated: Boolean(session),
        authRequired: requireAuthForSync,
        googleOAuthConfigured: getGoogleOAuthConfig(env).configured,
        requestId,
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/health/ready') {
      const probeStarted = performance.now();
      const migrations = await store.getAppliedMigrations();
      const latestVersion =
        migrations.length > 0 ? Number(migrations[migrations.length - 1].version) : 0;
      const ready = latestVersion >= NORMALIZED_SCHEMA_VERSION;
      return jsonResponse(request, env, ready ? 200 : 503, {
        ok: ready,
        ready,
        engine: 'd1',
        storage: 'd1',
        environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
        schemaVersion: latestVersion,
        expectedSchemaVersion: NORMALIZED_SCHEMA_VERSION,
        dbLatencyMs: Number((performance.now() - probeStarted).toFixed(2)),
        requestId,
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'POST' && pathname === '/api/telemetry/errors') {
      if (!isAllowedTelemetryOrigin(request, env)) {
        return jsonResponse(request, env, 403, { error: 'INVALID_ORIGIN' });
      }
      if (!checkRateLimit(`telemetry:${clientIp}`, 25, 60_000, disableRateLimit)) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const body = await readJsonBody(request, 32 * 1024);
      const recorded = edgeMetrics.recordClientError({
        requestId,
        message: body?.message,
        stack: body?.stack,
        pagePath: body?.pagePath,
        appVersion: body?.appVersion,
        userAgent: request.headers.get('user-agent'),
      });
      const sig = `${recorded.pagePath || ''}:${String(recorded.message || '').slice(0, 120)}`;
      const shouldForward = shouldForwardTelemetrySignature(sig, 30_000);
      emitStructuredLog(
        {
          level: 'error',
          engine: 'd1',
          environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
          requestId,
          method: 'POST',
          path: pathname,
          status: 202,
          errorCode: 'CLIENT_CRASH_REPORT',
          message: recorded.message,
        },
        env
      );
      if (env.SENTRY_DSN && shouldForward) {
        await scheduleBg(
          forwardToSentryEnvelope({
            dsn: env.SENTRY_DSN,
            environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
            event: {
              level: 'error',
              engine: 'd1',
              source: body?.source || 'client',
              requestId,
              message: recorded.message,
              stack: recorded.stack,
              pagePath: recorded.pagePath,
            },
          })
        );
      }
      return jsonResponse(request, env, 202, {
        ok: true,
        id: recorded.id,
        redacted: true,
        deduplicated: !shouldForward,
      });
    }

    // 3. Public Invite Lookup
    if (method === 'GET' && pathname.startsWith('/api/invites/')) {
      const code = decodeURIComponent(pathname.slice('/api/invites/'.length));
      const inv = await store.getInviteByCode(code);
      if (!inv || !inv.valid) {
        return jsonResponse(request, env, 404, { error: 'INVITE_INVALID_OR_EXPIRED' });
      }
      return jsonResponse(request, env, 200, {
        ok: true,
        invite: {
          code: inv.code,
          householdName: inv.householdName,
          role: inv.role,
          invitedEmail: inv.invitedEmail,
          expiresAt: inv.expiresAt,
        },
      });
    }

    // 4. Auth Routes
    if (method === 'POST' && pathname === '/api/auth/signup') {
      if (!(await checkDistributedRateLimit(env, `signup:${clientIp}`, 25, 60_000, disableRateLimit))) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const body = await readJsonBody(request, 64 * 1024);
      const email = String(body?.email ?? '').trim().toLowerCase();
      const name = String(body?.name ?? '').trim();
      const password = String(body?.password ?? '');
      const hasInvite = Boolean(body?.inviteCode && String(body.inviteCode).trim());
      const role = hasInvite
        ? ['admin', 'partner', 'dependent', 'advisor'].includes(body?.role)
          ? body.role
          : 'partner'
        : body?.role === 'partner'
          ? 'partner'
          : 'admin';
      if (!name || !email.includes('@') || password.length < 6) {
        return jsonResponse(request, env, 400, { error: 'INVALID_SIGNUP_FIELDS' });
      }
      const created = await store.createUser({
        name,
        email,
        password,
        role,
        memberId: String(body?.memberId ?? `m-${Date.now()}`),
        avatar: String(body?.avatar ?? '🧑🏽‍💻'),
        householdName: body?.householdName,
        planTier: 'free',
        inviteCode: body?.inviteCode,
      });
      if (created.invalidInvite) {
        return jsonResponse(request, env, 400, { error: 'INVITE_INVALID_OR_EXPIRED' });
      }
      if (created.exists) {
        return jsonResponse(request, env, 409, { error: 'EMAIL_EXISTS' });
      }
      return jsonResponse(
        request,
        env,
        200,
        { ok: true, session: sanitizeSessionForJson(created.session) },
        { 'Set-Cookie': formatSessionCookie(request, created.session.token) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      if (!(await checkDistributedRateLimit(env, `login:${clientIp}`, 35, 60_000, disableRateLimit))) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const body = await readJsonBody(request, 64 * 1024);
      const email = String(body?.email ?? '').trim().toLowerCase();
      if (
        email &&
        !(await checkDistributedRateLimit(env, `login-email:${email}`, 15, 60_000, disableRateLimit))
      ) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const password = String(body?.password ?? '');
      const verified = await store.verifyUserLogin(email, password);
      if (!verified) {
        return jsonResponse(request, env, 401, { error: 'INVALID_CREDENTIALS' });
      }
      return jsonResponse(
        request,
        env,
        200,
        { ok: true, session: sanitizeSessionForJson(verified) },
        { 'Set-Cookie': formatSessionCookie(request, verified.token) }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const session = await resolveSession();
      const googleOAuthConfigured = getGoogleOAuthConfig(env).configured;
      if (!session) {
        return jsonResponse(request, env, 200, {
          authenticated: false,
          session: null,
          googleOAuthConfigured,
        });
      }
      return jsonResponse(request, env, 200, {
        authenticated: true,
        googleOAuthConfigured,
        session: {
          token: '',
          userId: session.userId,
          householdId: session.householdId,
          householdName: session.householdName,
          name: session.name,
          email: session.email,
          role: session.role,
          memberId: session.memberId,
          avatar: session.avatar,
          planTier: session.planTier,
          planStatus: session.planStatus,
          trialEndsAt: session.trialEndsAt ?? undefined,
          planExpiresAt: session.planExpiresAt ?? undefined,
          isDemo: false,
        },
      });
    }

    if (method === 'GET' && pathname === '/api/auth/google/start') {
      if (!(await checkDistributedRateLimit(env, `oauth-start:${clientIp}`, 30, 60_000, disableRateLimit))) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const origin = resolveRequestOrigin(request, env);
      const oauth = getGoogleOAuthConfig(env);
      if (!oauth.configured) {
        return redirectResponse(request, env, `${origin}/?authError=google_not_configured`);
      }
      const mode = url.searchParams.get('mode') || 'signin';
      const inviteCode = url.searchParams.get('invite') || '';
      const nextPlan = url.searchParams.get('plan') || '';
      const redirectUri =
        String(env.GOOGLE_REDIRECT_URI || '').trim() || `${origin}/api/auth/google/callback`;
      const state = await buildGoogleState({
        secret: oauth.stateSecret,
        mode,
        inviteCode,
        nextPlan,
      });
      const oauthNonce = extractGoogleStateNonce(state);
      return redirectResponse(
        request,
        env,
        buildGoogleAuthorizeUrl({
          clientId: oauth.clientId,
          redirectUri,
          state,
        }),
        { 'Set-Cookie': formatOAuthNonceCookie(request, oauthNonce, 600) }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/google/callback') {
      if (!checkRateLimit(`oauth-callback:${clientIp}`, 30, 60_000, disableRateLimit)) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const origin = resolveRequestOrigin(request, env);
      const oauth = getGoogleOAuthConfig(env);
      const clearNonceHeader = { 'Set-Cookie': formatOAuthNonceCookie(request, '', 0) };
      const errParam = url.searchParams.get('error');
      if (errParam) {
        const authErr = errParam === 'access_denied' ? 'google_cancelled' : 'google_oauth_failed';
        return redirectResponse(request, env, `${origin}/?authError=${authErr}`, clearNonceHeader);
      }
      if (!oauth.configured) {
        return redirectResponse(request, env, `${origin}/?authError=google_not_configured`, clearNonceHeader);
      }
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      const cookies = parseCookies(request);
      const expectedNonce = String(cookies[OAUTH_NONCE_COOKIE_NAME] || '');
      const stateCheck = await verifyGoogleState({
        secret: oauth.stateSecret,
        state,
        expectedNonce,
      });
      if (!stateCheck.ok) {
        return redirectResponse(
          request,
          env,
          `${origin}/?authError=${encodeURIComponent(stateCheck.error)}`,
          clearNonceHeader
        );
      }
      if (!code) {
        return redirectResponse(
          request,
          env,
          `${origin}/?authError=google_token_exchange_failed`,
          clearNonceHeader
        );
      }
      try {
        const redirectUri =
          String(env.GOOGLE_REDIRECT_URI || '').trim() || `${origin}/api/auth/google/callback`;
        const profile = await exchangeGoogleCode({
          code,
          clientId: oauth.clientId,
          clientSecret: oauth.clientSecret,
          redirectUri,
        });
        const userRes = await store.upsertGoogleUser({
          email: profile.email,
          name: profile.name,
          googleSub: profile.sub,
          avatarUrl: profile.picture,
          inviteCode: stateCheck.inviteCode,
          emailVerified: profile.email_verified,
        });
        const { token } = await store.createSession({
          userId: userRes.userId,
          householdId: userRes.householdId,
          role: userRes.role,
        });
        const qs = new URLSearchParams({ oauth: 'ok' });
        if (userRes.isNewUser) qs.set('oauthNew', '1');
        if (stateCheck.nextPlan) qs.set('postAuthPlan', stateCheck.nextPlan);
        return redirectResponse(request, env, `${origin}/?${qs.toString()}`, {
          'Set-Cookie': [
            formatSessionCookie(request, token),
            formatOAuthNonceCookie(request, '', 0),
          ],
        });
      } catch (err) {
        const authErr = String(err?.code || 'google_oauth_failed');
        return redirectResponse(
          request,
          env,
          `${origin}/?authError=${encodeURIComponent(authErr)}`,
          clearNonceHeader
        );
      }
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const token = extractSessionToken(request);
      if (token) await store.deleteSessionByToken(token);
      return jsonResponse(
        request,
        env,
        200,
        { ok: true },
        { 'Set-Cookie': formatSessionCookie(request, '', 0) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const session = await resolveSession();
      if (!session) {
        return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      }
      const body = await readJsonBody(request, 16 * 1024);
      const curPw = String(body?.currentPassword ?? '');
      const nextPw = String(body?.newPassword ?? '');
      if (nextPw.length < 6) {
        return jsonResponse(request, env, 400, { error: 'PASSWORD_TOO_SHORT' });
      }
      const resPw = await store.rotateUserPassword(session.userId, curPw, nextPw);
      if (!resPw.ok) {
        return jsonResponse(request, env, 401, { error: resPw.error });
      }
      const { token } = await store.createSession({
        userId: session.userId,
        householdId: session.householdId,
        role: session.role,
      });
      return jsonResponse(
        request,
        env,
        200,
        { ok: true },
        { 'Set-Cookie': formatSessionCookie(request, token) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/forgot-password') {
      if (!(await checkDistributedRateLimit(env, `forgot:${clientIp}`, 10, 60_000, disableRateLimit))) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const body = await readJsonBody(request, 16 * 1024);
      const email = String(body?.email ?? '').trim().toLowerCase();
      if (!email.includes('@')) {
        return jsonResponse(request, env, 400, { error: 'INVALID_EMAIL' });
      }
      const createdReset = await store.createPasswordResetToken(email, 30);
      let delivery = env.RESEND_API_KEY ? 'email_queued' : 'email_not_configured';
      if (createdReset && env.RESEND_API_KEY) {
        const origin = resolveRequestOrigin(request, env);
        const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(createdReset.token)}`;
        const mail = buildPasswordResetEmail({ name: createdReset.name, resetUrl });
        await scheduleBg(
          sendTransactionalEmail({
            to: createdReset.email,
            subject: mail.subject,
            html: mail.html,
            env,
          })
        );
      }
      return jsonResponse(request, env, 200, { ok: true, delivery });
    }

    if (method === 'POST' && pathname === '/api/auth/reset-password') {
      if (!(await checkDistributedRateLimit(env, `reset:${clientIp}`, 15, 60_000, disableRateLimit))) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      const body = await readJsonBody(request, 16 * 1024);
      const token = String(body?.token ?? '').trim();
      const newPassword = String(body?.newPassword ?? '');
      if (newPassword.length < 6) {
        return jsonResponse(request, env, 400, { error: 'PASSWORD_TOO_SHORT' });
      }
      const resReset = await store.consumePasswordResetToken({ token, newPassword });
      if (!resReset.ok) {
        return jsonResponse(request, env, 400, { error: resReset.error });
      }
      return jsonResponse(request, env, 200, { ok: true });
    }

    if (method === 'DELETE' && pathname === '/api/account') {
      const session = await resolveSession();
      if (!session) {
        return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      }
      if (session.role !== 'admin') {
        return jsonResponse(request, env, 403, { error: 'ADMIN_ONLY_DELETE_HOUSEHOLD' });
      }
      await store.deleteHouseholdCascade(session.householdId);
      return jsonResponse(
        request,
        env,
        200,
        { ok: true },
        { 'Set-Cookie': formatSessionCookie(request, '', 0) }
      );
    }

    // 5. Invites Management (Admin)
    if (pathname === '/api/invites') {
      const session = await resolveSession();
      if (!session) {
        return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      }
      if (session.role !== 'admin') {
        return jsonResponse(request, env, 403, { error: 'ADMIN_ONLY' });
      }
      if (method === 'GET') {
        return jsonResponse(request, env, 200, {
          invites: await store.listInvites(session.householdId),
        });
      }
      if (method === 'POST') {
        const body = await readJsonBody(request, 16 * 1024);
        const inv = await store.createInvite({
          householdId: session.householdId,
          role: body?.role,
          invitedEmail: body?.email,
          createdByUserId: session.userId,
        });
        const origin = resolveRequestOrigin(request, env);
        const inviteUrl = `${origin}/invite?code=${encodeURIComponent(inv.code)}`;
        if (inv.invitedEmail && env.RESEND_API_KEY) {
          const mail = buildInviteEmail({
            householdName: session.householdName,
            role: inv.role,
            inviteUrl,
          });
          await scheduleBg(
            sendTransactionalEmail({
              to: inv.invitedEmail,
              subject: mail.subject,
              html: mail.html,
              env,
            })
          );
        }
        return jsonResponse(request, env, 200, {
          ok: true,
          invite: inv,
          inviteUrl,
        });
      }
    }

    if (method === 'POST' && pathname === '/api/invites/accept') {
      const session = await resolveSession();
      if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      const body = await readJsonBody(request, 16 * 1024);
      const accepted = await store.acceptInvite({
        code: body?.code,
        user: session,
        rawToken: session.token,
      });
      if (!accepted.ok) {
        return jsonResponse(request, env, accepted.error === 'INVITE_EMAIL_MISMATCH' ? 403 : 400, {
          error: accepted.error || 'INVALID_OR_EXPIRED_INVITE',
        });
      }
      const extraHeaders = accepted.session?.token
        ? { 'Set-Cookie': formatSessionCookie(request, accepted.session.token) }
        : {};
      const safeAccepted = accepted.session
        ? { ...accepted, session: sanitizeSessionForJson(accepted.session) }
        : accepted;
      return jsonResponse(request, env, 200, safeAccepted, extraHeaders);
    }

    // 5a. Advisor Multi-Client Switching & Household Grant Revocation
    if (method === 'GET' && pathname === '/api/advisor/clients') {
      const session = await resolveSession();
      if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      if (session.role !== 'advisor') return jsonResponse(request, env, 403, { error: 'ADVISOR_ONLY' });
      return jsonResponse(request, env, 200, {
        clients: await store.listAdvisorClients(session.userId),
      });
    }

    if (method === 'POST' && pathname === '/api/advisor/switch') {
      const session = await resolveSession();
      if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      if (session.role !== 'advisor') return jsonResponse(request, env, 403, { error: 'ADVISOR_ONLY' });
      const body = await readJsonBody(request, 8 * 1024);
      const switched = await store.switchAdvisorSessionHousehold(
        session.token,
        String(body?.householdId || '').trim(),
        session.userId
      );
      if (!switched.ok) {
        return jsonResponse(request, env, 403, { error: switched.error || 'GRANT_REVOKED' });
      }
      return jsonResponse(request, env, 200, {
        ok: true,
        session: sanitizeSessionForJson(switched.session),
      });
    }

    if (method === 'GET' && pathname === '/api/household/grants') {
      const session = await resolveSession();
      if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      if (session.role !== 'admin') return jsonResponse(request, env, 403, { error: 'ADMIN_ONLY' });
      return jsonResponse(request, env, 200, {
        grants: await store.listHouseholdAdvisorGrants(session.householdId),
      });
    }

    if (method === 'POST' && pathname.startsWith('/api/household/grants/') && pathname.endsWith('/revoke')) {
      const session = await resolveSession();
      if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      if (session.role !== 'admin') return jsonResponse(request, env, 403, { error: 'ADMIN_ONLY' });
      const grantId = decodeURIComponent(
        pathname.slice('/api/household/grants/'.length, -'/revoke'.length)
      ).trim();
      const revoked = await store.revokeAdvisorGrant(session.householdId, grantId, session.userId);
      if (!revoked.ok) return jsonResponse(request, env, 404, { error: 'GRANT_NOT_FOUND' });
      return jsonResponse(request, env, 200, revoked);
    }

    if (
      pathname === '/api/operator/metrics' ||
      pathname === '/api/operator/cases' ||
      pathname.startsWith('/api/operator/cases/')
    ) {
      const operatorSecret = String(env.OPERATOR_API_KEY || '').trim();
      if (!operatorSecret) {
        return jsonResponse(request, env, 503, { error: 'OPERATOR_API_NOT_CONFIGURED' });
      }
      const supplied = String(request.headers.get('x-operator-key') || '').trim();
      const [expectedHash, suppliedHash] = await Promise.all([
        sha256Hex(operatorSecret),
        sha256Hex(supplied),
      ]);
      if (!supplied || !safeHexEqual(suppliedHash, expectedHash)) {
        return jsonResponse(request, env, 401, { error: 'UNAUTHORIZED_OPERATOR' });
      }
      if (method === 'GET' && pathname === '/api/operator/metrics') {
        return jsonResponse(request, env, 200, {
          ok: true,
          metrics: edgeMetrics.getSnapshot(),
          requestId,
        });
      }
      if (method === 'GET' && pathname === '/api/operator/cases') {
        const statusFilter = url.searchParams.get('status');
        return jsonResponse(request, env, 200, {
          ok: true,
          cases: await store.listSupportCases(statusFilter),
        });
      }
      if (method === 'PATCH' && pathname.startsWith('/api/operator/cases/')) {
        const caseId = decodeURIComponent(pathname.slice('/api/operator/cases/'.length)).trim();
        const body = await readJsonBody(request, 16 * 1024);
        const updated = await store.updateSupportCase(caseId, {
          status: body?.status,
          operatorNote: body?.operatorNote,
          actor: 'operator',
        });
        if (!updated) return jsonResponse(request, env, 404, { error: 'CASE_NOT_FOUND' });
        return jsonResponse(request, env, 200, { ok: true, supportCase: updated });
      }
    }

    // 5b. In-App Support & User Feedback
    if (pathname === '/api/feedback') {
      const session = await resolveSession();
      if (method === 'GET') {
        if (!session) return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
        return jsonResponse(request, env, 200, {
          feedback: await store.listFeedback(session.householdId),
        });
      }
      if (method === 'POST') {
        if (!checkRateLimit(`feedback:${clientIp}`, 15, 60_000, disableRateLimit)) {
          return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
        }
        const body = await readJsonBody(request, 32 * 1024);
        const message = String(body?.message ?? '').trim();
        if (message.length < 4) {
          return jsonResponse(request, env, 400, { error: 'FEEDBACK_TOO_SHORT' });
        }
        const category = String(body?.category ?? 'general').trim();
        const userEmail = session?.email || (body?.email ? String(body.email).trim() : null);
        const userName = session?.name || (body?.name ? String(body.name).trim() : 'Guest User');
        const supportCase = await store.createSupportCase({
          householdId: session?.householdId ?? null,
          userId: session?.userId ?? null,
          category,
          message,
          appVersion: body?.appVersion ? String(body.appVersion) : '1.0.0',
          pagePath: body?.pageView ? String(body.pageView) : null,
        });
        const saved = await store.saveFeedback({
          householdId: session?.householdId ?? null,
          userId: session?.userId ?? null,
          userEmail,
          userName,
          category,
          message: supportCase.messageRedacted,
          pageView: body?.pageView ? String(body.pageView) : null,
        });
        const alertTo = env.SUPPORT_ALERT_EMAIL || 'shalinpatel1102@gmail.com';
        if (env.RESEND_API_KEY) {
          const mail = buildFeedbackAlertEmail({
            userName,
            userEmail,
            category: `${category} (${supportCase.refCode})`,
            message: supportCase.messageRedacted,
            pageView: body?.pageView,
          });
          await scheduleBg(
            sendTransactionalEmail({
              to: alertTo,
              replyTo: userEmail || undefined,
              subject: mail.subject,
              html: mail.html,
              env,
            })
          );
        }
        return jsonResponse(request, env, 200, {
          ok: true,
          id: saved.id,
          refCode: supportCase.refCode,
          redacted: true,
        });
      }
    }

    // 6. Billing & Subscriptions
    if (pathname.startsWith('/api/billing/')) {
      const session = await resolveSession();
      if (!session) {
        return jsonResponse(request, env, 401, { error: 'AUTH_REQUIRED' });
      }
      if (!checkRateLimit(`billing:${session.householdId}`, 30, 60_000, disableRateLimit)) {
        return jsonResponse(request, env, 429, { error: 'RATE_LIMITED' });
      }
      if (session.role === 'dependent') {
        return jsonResponse(request, env, 403, { error: 'BILLING_RESTRICTED' });
      }
      if (session.role === 'advisor' || session.isCrossHousehold) {
        if (!(await store.hasActiveAdvisorGrant(session.householdId, session.userId))) {
          return jsonResponse(request, env, 403, { error: 'GRANT_REVOKED' });
        }
        if (method !== 'GET') {
          return jsonResponse(request, env, 403, { error: 'ADVISOR_READ_ONLY' });
        }
      }

      if (method === 'GET' && pathname === '/api/billing/invoices') {
        return jsonResponse(request, env, 200, {
          household: await store.getHousehold(session.householdId),
          invoices: await store.listInvoices(session.householdId),
        });
      }

      if (method === 'POST' && pathname === '/api/billing/trial') {
        const hh = await store.getHousehold(session.householdId);
        if (hh?.trialEndsAt) {
          return jsonResponse(request, env, 409, { error: 'TRIAL_ALREADY_USED' });
        }
        const trialEndsAt = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
        const updated = await store.updateHouseholdBilling(session.householdId, {
          planTier: 'plus',
          planStatus: 'trialing',
          trialEndsAt,
        });
        return jsonResponse(request, env, 200, { ok: true, household: updated });
      }

      if (method === 'POST' && pathname === '/api/billing/validate-promo') {
        const body = await readJsonBody(request, 16 * 1024);
        const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
        const currency = body?.currency === 'USD' ? 'USD' : 'INR';
        const pricing = getPlanPriceMinor(tier, currency, billingCycle);
        if (!pricing) {
          return jsonResponse(request, env, 400, { error: 'INVALID_PLAN_TIER' });
        }
        const promo = resolvePromoDiscount({
          promoCode: body?.promoCode,
          amountMinor: pricing.amountMinor,
          currency: pricing.currency,
          env,
        });
        if (!promo.valid) {
          return jsonResponse(request, env, 404, { error: 'INVALID_PROMO_CODE' });
        }
        return jsonResponse(request, env, 200, { ok: true, promo });
      }

      if (method === 'POST' && pathname === '/api/billing/checkout') {
        const body = await readJsonBody(request, 32 * 1024);
        const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
        const currency = body?.currency === 'USD' ? 'USD' : 'INR';
        const origin = resolveRequestOrigin(request, env);
        const checkout = await createGatewayCheckout({
          householdId: session.householdId,
          userEmail: session.email,
          tier,
          billingCycle,
          currency,
          gstNumber: body?.gstNumber ? String(body.gstNumber).trim() : '',
          promoCode: body?.promoCode ? String(body.promoCode).trim() : '',
          baseUrl: origin,
          env: { NODE_ENV: 'production', ...env },
        });
        if (checkout.orderId) {
          await store.savePendingOrder({
            orderId: checkout.orderId,
            householdId: session.householdId,
            provider: checkout.provider,
            planTier: checkout.tier,
            billingCycle: checkout.billingCycle,
            currency: checkout.currency,
            amountMinor: checkout.amountMinor,
          });
        }
        return jsonResponse(request, env, 200, { ok: true, checkout });
      }

      if (method === 'POST' && pathname === '/api/billing/razorpay/verify') {
        const body = await readJsonBody(request, 32 * 1024);
        const orderId = String(body?.razorpay_order_id ?? '');
        const paymentId = String(body?.razorpay_payment_id ?? '');
        const signature = String(body?.razorpay_signature ?? '');
        const secret = env.RAZORPAY_KEY_SECRET || '';
        const valid = await verifyRazorpayPaymentSignatureWeb({
          orderId,
          paymentId,
          signature,
          secret,
        });
        if (!valid) {
          return jsonResponse(request, env, 401, { error: 'INVALID_PAYMENT_SIGNATURE' });
        }
        const pendingOrder = await store.getPendingOrder(orderId);
        if (pendingOrder && pendingOrder.householdId !== session.householdId) {
          return jsonResponse(request, env, 403, { error: 'ORDER_HOUSEHOLD_MISMATCH' });
        }
        if (!pendingOrder && env.NODE_ENV !== 'test' && env.ALLOW_TEST_BILLING !== 'true') {
          return jsonResponse(request, env, 404, { error: 'ORDER_NOT_FOUND' });
        }
        const tier = pendingOrder
          ? pendingOrder.planTier
          : body?.tier === 'advisor'
            ? 'advisor'
            : 'plus';
        const billingCycle = pendingOrder
          ? pendingOrder.billingCycle
          : body?.billingCycle === 'monthly'
            ? 'monthly'
            : 'yearly';
        const price = getPlanPriceMinor(tier, 'INR', billingCycle);
        const currentHh = await store.getHousehold(session.householdId);
        const expiresAt = computePlanExpiryIso(billingCycle, currentHh?.planExpiresAt);
        const updated = await store.updateHouseholdBilling(session.householdId, {
          planTier: tier,
          planStatus: 'active',
          billingCycle,
          planExpiresAt: expiresAt,
          billingProvider: 'razorpay',
        });
        await store.recordInvoice({
          householdId: session.householdId,
          provider: 'razorpay',
          providerPaymentId: paymentId,
          providerOrderId: orderId,
          planTier: tier,
          billingCycle,
          currency: 'INR',
          amountMinor: pendingOrder?.amountMinor ?? price?.amountMinor ?? 100,
          gstNumber: body?.gstNumber ? String(body.gstNumber).trim() : null,
          status: 'paid',
        });
        if (env.RESEND_API_KEY && session.email) {
          const paidMinor = pendingOrder?.amountMinor ?? price?.amountMinor ?? 100;
          const mail = buildReceiptEmail({
            householdName: session.householdName,
            planName: tier === 'advisor' ? 'Advisor Practice' : 'Family Plus',
            billingCycle,
            amountDisplay: `₹${(paidMinor / 100).toFixed(2).replace(/\.00$/, '')}`,
            paymentId,
          });
          await scheduleBg(
            sendTransactionalEmail({
              to: session.email,
              subject: mail.subject,
              html: mail.html,
              env,
            })
          );
        }
        return jsonResponse(request, env, 200, { ok: true, household: updated });
      }

      if (method === 'POST' && pathname === '/api/billing/sandbox/complete') {
        if (!allowSandboxBilling(env)) {
          return jsonResponse(request, env, 403, { error: 'SANDBOX_BILLING_DISABLED' });
        }
        const body = await readJsonBody(request, 32 * 1024);
        const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
        const currency = body?.currency === 'USD' ? 'USD' : 'INR';
        const price = getPlanPriceMinor(tier, currency, billingCycle);
        const expiresAt = computePlanExpiryIso(billingCycle);
        const updated = await store.updateHouseholdBilling(session.householdId, {
          planTier: tier,
          planStatus: 'active',
          billingCycle,
          planExpiresAt: expiresAt,
          billingProvider: currency === 'INR' ? 'razorpay' : 'stripe',
        });
        await store.recordInvoice({
          householdId: session.householdId,
          provider: currency === 'INR' ? 'razorpay-sandbox' : 'stripe-sandbox',
          providerPaymentId: `pay_sandbox_${Date.now()}`,
          providerOrderId: body?.orderId ? String(body.orderId) : `ord_sandbox_${Date.now()}`,
          planTier: tier,
          billingCycle,
          currency,
          amountMinor: price?.amountMinor ?? 100,
          gstNumber: body?.gstNumber ? String(body.gstNumber).trim() : null,
          status: 'sandbox_paid',
        });
        return jsonResponse(request, env, 200, { ok: true, household: updated });
      }

      if (method === 'POST' && pathname === '/api/billing/sandbox-outcome') {
        if (!allowSandboxBilling(env)) {
          return jsonResponse(request, env, 403, { error: 'SANDBOX_BILLING_DISABLED' });
        }
        const body = await readJsonBody(request, 32 * 1024);
        const outcome = String(body?.outcome || '').trim().toLowerCase();
        if (!['pending', 'failed', 'cancelled', 'captured'].includes(outcome)) {
          return jsonResponse(request, env, 400, { error: 'INVALID_SANDBOX_OUTCOME' });
        }
        const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
        const currency = body?.currency === 'USD' ? 'USD' : 'INR';
        const price = getPlanPriceMinor(tier, currency, billingCycle);
        const orderId = body?.orderId ? String(body.orderId) : `ord_sandbox_${Date.now()}`;
        const paymentKey = `pay_sandbox_${orderId}`;
        const statusMap = {
          pending: 'pending',
          failed: 'failed',
          cancelled: 'cancelled',
          captured: 'sandbox_paid',
        };
        await store.recordInvoiceOutcome({
          householdId: session.householdId,
          provider: currency === 'INR' ? 'razorpay-sandbox' : 'stripe-sandbox',
          providerPaymentId: paymentKey,
          providerOrderId: orderId,
          planTier: tier,
          billingCycle,
          currency,
          amountMinor: price?.amountMinor ?? 100,
          gstNumber: body?.gstNumber ? String(body.gstNumber).trim() : null,
          status: statusMap[outcome],
        });
        let household = await store.getHousehold(session.householdId);
        if (outcome === 'captured') {
          const expiresAt = computePlanExpiryIso(billingCycle);
          household = await store.updateHouseholdBilling(session.householdId, {
            planTier: tier,
            planStatus: 'active',
            billingCycle,
            planExpiresAt: expiresAt,
            billingProvider: currency === 'INR' ? 'razorpay' : 'stripe',
          });
        }
        return jsonResponse(request, env, 200, {
          ok: true,
          outcome,
          status: statusMap[outcome],
          household,
        });
      }

      if (method === 'POST' && pathname === '/api/billing/refund') {
        if (session.role !== 'admin') {
          return jsonResponse(request, env, 403, { error: 'ADMIN_ONLY' });
        }
        const body = await readJsonBody(request, 16 * 1024);
        const requestedInvoiceId = body?.invoiceId ? String(body.invoiceId) : null;
        const preview = await store.refundHouseholdPayment(
          session.householdId,
          requestedInvoiceId,
          { maxWindowDays: 7, dryRun: true }
        );
        if (!preview.ok) {
          return jsonResponse(request, env, 400, { error: preview.error || 'NO_REFUNDABLE_PAYMENT' });
        }
        if (preview.alreadyRefunded) {
          return jsonResponse(request, env, 200, {
            ok: true,
            alreadyRefunded: true,
            refundedInvoiceId: preview.refundedInvoiceId,
            household: preview.household,
          });
        }

        let targetStatus = 'refunded';
        let gatewayRefundId = null;
        const inv = preview.invoice;
        if (
          inv &&
          inv.status === 'paid' &&
          isLiveChargesExplicitlyApproved(env) &&
          (inv.provider === 'razorpay' || inv.provider === 'stripe')
        ) {
          const gwRes = await createGatewayRefund({
            provider: inv.provider,
            paymentId: inv.providerPaymentId,
            amountMinor: inv.amountMinor,
            invoiceId: inv.id,
            env,
          });
          if (!gwRes.ok) {
            return jsonResponse(request, env, 502, {
              error: 'GATEWAY_REFUND_FAILED',
              detail: gwRes.error,
            });
          }
          gatewayRefundId = gwRes.refundId;
          targetStatus = 'refund_pending';
        }

        const resRefund = await store.refundHouseholdPayment(
          session.householdId,
          inv?.id ?? requestedInvoiceId,
          { maxWindowDays: 7, targetStatus }
        );
        if (!resRefund.ok) {
          return jsonResponse(request, env, 400, { error: resRefund.error || 'NO_REFUNDABLE_PAYMENT' });
        }
        return jsonResponse(request, env, 200, {
          ok: true,
          alreadyRefunded: Boolean(resRefund.alreadyRefunded),
          refundedInvoiceId: resRefund.refundedInvoiceId,
          status: resRefund.status || targetStatus,
          ...(gatewayRefundId ? { gatewayRefundId } : {}),
          household: resRefund.household,
        });
      }
    }

    // 7. Tenant-Scoped Data Sync & Receipts
    const tenant = await resolveDataTenant();
    if (!tenant.ok) {
      return jsonResponse(request, env, tenant.statusCode, { error: tenant.error });
    }
    const { householdId, role, session } = tenant;

    if (method === 'GET' && pathname === '/api/state') {
      const snap = await store.getSnapshot(householdId);
      return jsonResponse(request, env, 200, {
        ...snap,
        state: sanitizeStateForRole(snap.state, role, session?.memberId),
      });
    }

    if (method === 'PUT' && pathname === '/api/state') {
      if (session && role === 'advisor') {
        return jsonResponse(request, env, 403, { error: 'ADVISOR_READ_ONLY' });
      }
      const body = await readJsonBody(request, 4 * 1024 * 1024);
      const validation = validateStatePayload(body?.state);
      if (!validation.ok) {
        return jsonResponse(request, env, 400, {
          error: validation.error,
          detail: validation.detail,
        });
      }

      let nextState = body.state;
      if (session && role === 'dependent') {
        const existing = (await store.getSnapshot(householdId))?.state;
        if (existing) {
          nextState = mergeDependentStateUpdate(existing, body.state, session.memberId);
        }
      }

      const result = await store.updateSnapshot({
        householdId,
        baseRevision: Number(body.baseRevision ?? 0),
        state: nextState,
        actor: body.actor,
        auditEntry: body.auditEntry,
        force: Boolean(body.force),
      });

      if (result.conflict) {
        return jsonResponse(request, env, 409, {
          error: 'SYNC_CONFLICT',
          serverRevision: result.snapshot.revision,
          serverState: sanitizeStateForRole(result.snapshot.state, role, session?.memberId),
          updatedAt: result.snapshot.updatedAt,
          activity: result.snapshot.activity,
        });
      }

      return jsonResponse(request, env, 200, {
        revision: result.revision,
        updatedAt: result.updatedAt,
        activity: result.activity,
      });
    }

    if (method === 'POST' && pathname === '/api/sync/delta') {
      const body = await readJsonBody(request, 2 * 1024 * 1024);
      const deltaPayload = body?.delta ?? {
        upserts: body?.upserts ?? {},
        deletes: body?.deletes ?? {},
        ...(body?.settings !== undefined ? { settings: body.settings } : {}),
        ...(body?.emergencyInfo !== undefined ? { emergencyInfo: body.emergencyInfo } : {}),
        ...(body?.emergencyDeleted ? { emergencyDeleted: true } : {}),
      };
      const validation = validateDeltaPayload(deltaPayload);
      if (!validation.ok) {
        return jsonResponse(request, env, 400, {
          error: validation.error,
          detail: validation.detail,
        });
      }
      const guard = guardDeltaForRole(
        deltaPayload,
        session ? role : 'admin',
        session?.memberId ?? null
      );
      if (!guard.ok) {
        return jsonResponse(request, env, guard.statusCode || 403, { error: guard.error });
      }
      const result = await store.applyDeltaSync({
        householdId,
        baseRevision: Number(body?.baseRevision ?? 0),
        delta: deltaPayload,
        strategy: body?.strategy || 'lww',
        clientUpdatedAt: body?.clientUpdatedAt,
        actor: body?.actor,
        auditEntry: body?.auditEntry,
        force: Boolean(body?.force),
        role: session ? role : 'admin',
        scopedMemberId: session?.memberId ?? null,
      });
      return jsonResponse(request, env, 200, {
        ...result,
        serverChanges: sanitizeChangesForRole(result.serverChanges, role, session?.memberId),
      });
    }

    if (method === 'GET' && pathname === '/api/sync/changes') {
      const sinceRevision = Number(url.searchParams.get('sinceRevision') ?? 0);
      const changes = await store.getChangesSince(householdId, sinceRevision);
      return jsonResponse(
        request,
        env,
        200,
        sanitizeChangesForRole(changes, role, session?.memberId)
      );
    }

    if (method === 'GET' && pathname === '/api/transactions') {
      const queryParams = Object.fromEntries(url.searchParams.entries());
      const searchRes = await store.searchTransactions(
        householdId,
        queryParams,
        role,
        session?.memberId ?? null
      );
      return jsonResponse(request, env, 200, searchRes);
    }

    if (method === 'GET' && pathname === '/api/receipts') {
      const receiptScope = session ? { role, memberId: session.memberId } : null;
      return jsonResponse(request, env, 200, {
        receipts: await store.listReceiptsMeta(householdId, receiptScope),
      });
    }

    if (pathname.startsWith('/api/receipts/')) {
      const id = decodeURIComponent(pathname.slice('/api/receipts/'.length));
      if (!id) {
        return jsonResponse(request, env, 400, { error: 'MISSING_RECEIPT_ID' });
      }
      const receiptScope = session ? { role, memberId: session.memberId } : null;
      if (method === 'GET') {
        const rec = await store.getReceipt(id, householdId, receiptScope);
        if (!rec) {
          return jsonResponse(request, env, 404, { error: 'NOT_FOUND' });
        }
        return jsonResponse(request, env, 200, rec);
      }
      if (method === 'PUT') {
        if (session && role === 'advisor') {
          return jsonResponse(request, env, 403, { error: 'ADVISOR_READ_ONLY' });
        }
        const body = await readJsonBody(request, 2 * 1024 * 1024);
        if (!body || typeof body.dataUrl !== 'string') {
          return jsonResponse(request, env, 400, { error: 'INVALID_RECEIPT_PAYLOAD' });
        }
        await store.saveReceipt(
          {
            id,
            txId: String(body.txId ?? ''),
            fileName: String(body.fileName ?? 'receipt.png'),
            mimeType: String(body.mimeType ?? 'image/png'),
            sizeBytes: Number(body.sizeBytes ?? 0),
            dataUrl: body.dataUrl,
            createdAt: body.createdAt,
          },
          householdId,
          receiptScope
        );
        return jsonResponse(request, env, 200, { ok: true, id });
      }
      if (method === 'DELETE') {
        if (session && role === 'advisor') {
          return jsonResponse(request, env, 403, { error: 'ADVISOR_READ_ONLY' });
        }
        await store.deleteReceipt(id, householdId, receiptScope);
        return jsonResponse(request, env, 200, { ok: true, id });
      }
    }

    return jsonResponse(request, env, 404, { error: 'API_ROUTE_NOT_FOUND' });
  } catch (err) {
    const status = err?.statusCode || 500;
    if (status >= 500 && env.SENTRY_DSN) {
      await scheduleBg(
        forwardToSentryEnvelope({
          dsn: env.SENTRY_DSN,
          environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
          event: {
            level: 'error',
            engine: 'd1',
            source: 'server',
            requestId,
            message: err?.message || 'INTERNAL_SERVER_ERROR',
            stack: err?.stack,
            pagePath: pathname,
          },
        })
      );
    }
    const isSafeCode =
      Boolean(err?.statusCode) &&
      typeof err?.message === 'string' &&
      /^[A-Z0-9_]+$/.test(err.message);
    return jsonResponse(request, env, status, {
      error: status >= 500 && !isSafeCode ? 'INTERNAL_SERVER_ERROR' : err?.message || 'REQUEST_ERROR',
      requestId,
    });
  }
}
