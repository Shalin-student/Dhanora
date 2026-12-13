import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createSyncDatabase } from './db.mjs';
import {
  computePlanExpiryIso,
  createGatewayCheckout,
  createGatewayRefund,
  getPlanPriceMinor,
  isLiveChargesExplicitlyApproved,
  resolvePromoDiscount,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from './billing.mjs';
import { safeHexEqual, sha256Hex } from './edge/billingCore.mjs';
import {
  buildFeedbackAlertEmail,
  buildInviteEmail,
  buildPasswordResetEmail,
  sendTransactionalEmail,
} from './edge/emailCore.mjs';
import {
  buildGoogleAuthorizeUrl,
  buildGoogleState,
  exchangeGoogleCode,
  extractGoogleStateNonce,
  verifyGoogleState,
} from './edge/oauthCore.mjs';
import {
  NORMALIZED_SCHEMA_VERSION,
  guardDeltaForRole,
  sanitizeChangesForRole,
  validateDeltaPayload,
} from './edge/ledgerSyncCore.mjs';
import {
  createMetricsCollector,
  emitStructuredLog,
  forwardToSentryEnvelope,
  resolveRequestId,
} from './edge/observability.mjs';
import {
  mergeDependentStateUpdate,
  sanitizeStateForRole,
  validateStatePayload,
} from './edge/stateGuard.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const SESSION_COOKIE_NAME = 'hl_session';
const OAUTH_NONCE_COOKIE_NAME = 'hl_oauth_nonce';

const PUBLIC_SITEMAP_PATHS = [
  '/',
  '/pricing',
  '/calculators',
  '/signin',
  '/signup',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/contact',
];

function sanitizeSessionForJson(session) {
  if (!session || typeof session !== 'object') return session;
  return { ...session, token: '' };
}

function resolveClientIp(req, env) {
  if (String(env?.TRUST_PROXY || '').trim().toLowerCase() === 'true') {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const hops = xff
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (hops.length > 0) {
        // Right-most hop added by trusted reverse proxy (cannot be spoofed by client header injection)
        return hops[hops.length - 1];
      }
    }
  }
  return String(req.socket?.remoteAddress || 'local').trim();
}

const KNOWN_NODE_SPA_PATHS = new Set([
  '/',
  '/pricing',
  '/calculators',
  '/signin',
  '/signup',
  '/invite',
  '/reset-password',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/contact',
  '/design-system',
  '/storybook',
  '/app',
]);

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end();
}

function readRawBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

async function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  const text = await readRawBody(req, maxBytes);
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { statusCode: 400 });
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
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

function isHttpsRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return proto === 'https' || Boolean(req.socket?.encrypted);
}

function formatSessionCookie(req, token, maxAgeSeconds = 14 * 86400) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function formatOAuthNonceCookie(req, nonce, maxAgeSeconds = 600) {
  const parts = [
    `${OAUTH_NONCE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/auth/google',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function resolveRequestOrigin(req, configuredBaseUrl) {
  if (configuredBaseUrl && String(configuredBaseUrl).trim()) {
    return String(configuredBaseUrl).trim().replace(/\/+$/, '');
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:4174';
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  return `${proto}://${host}`.replace(/\/+$/, '');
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

function escapeHtmlAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createSyncServer(options = {}) {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const dbPath =
    options.dbPath ?? path.resolve(process.cwd(), 'data', 'hearthledger.db');
  const distDir = options.distDir ?? path.resolve(process.cwd(), 'dist');
  const syncKey = options.syncKey ?? env.HEARTHLEDGER_SYNC_KEY ?? '';
  const requireAuthForSync =
    options.requireAuthForSync ?? env.REQUIRE_AUTH_FOR_SYNC === 'true';
  const configuredBaseUrl = options.appBaseUrl ?? env.APP_BASE_URL ?? '';
  const googleSiteVerification =
    options.googleSiteVerification ?? env.GOOGLE_SITE_VERIFICATION ?? '';

  const store = createSyncDatabase(dbPath);
  const metrics = createMetricsCollector('sqlite');
  // Map<householdId, Set<http.ServerResponse>>
  const sseChannels = new Map();
  // Map<rateKey, { count: number, resetAt: number }>
  const rateBuckets = new Map();
  const telemetryDedup = new Map();

  function checkRateLimit(key, maxRequests = 60, windowMs = 60_000) {
    if (options.disableRateLimit) return true;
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

  function isAllowedTelemetryOrigin(req) {
    const originHeader = req.headers.origin;
    if (!originHeader) return true;
    const reqOrigin = resolveRequestOrigin(req, configuredBaseUrl);
    const rawHostOrigin = `${isHttpsRequest(req) ? 'https' : 'http'}://${req.headers.host || 'localhost'}`;
    if (originHeader === reqOrigin || originHeader === rawHostOrigin) return true;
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

  function broadcastEvent(householdId, eventName, data) {
    const key = householdId || 'default';
    const clients = sseChannels.get(key);
    if (!clients || clients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
      try {
        client.write(frame);
      } catch {
        clients.delete(client);
      }
    }
  }

  function extractSessionToken(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }
    const cookies = parseCookies(req);
    return cookies[SESSION_COOKIE_NAME] || '';
  }

  function resolveSession(req) {
    const token = extractSessionToken(req);
    if (!token) return null;
    const row = store.getSessionByToken(token);
    if (!row) return null;
    const isCrossHousehold = Boolean(row.homeHouseholdId && row.householdId !== row.homeHouseholdId);
    return {
      ...row,
      role: isCrossHousehold ? 'advisor' : row.role,
      isCrossHousehold,
      token,
    };
  }

  function resolveDataTenant(req) {
    const session = resolveSession(req);
    if (session) {
      if (
        (session.role === 'advisor' || session.isCrossHousehold) &&
        !store.hasActiveAdvisorGrant(session.householdId, session.userId)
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

    // Legacy / LAN sync-key path for single-household headless sync & tests
    if (syncKey) {
      const header = req.headers['x-household-sync-key'];
      if (header !== syncKey) {
        return { ok: false, statusCode: 401, error: 'UNAUTHORIZED' };
      }
    }
    return { ok: true, session: null, householdId: 'default', role: 'admin' };
  }

  function allowSandboxBilling() {
    return (
      env.ALLOW_TEST_BILLING === 'true' ||
      (env.NODE_ENV !== 'production' && env.ALLOW_TEST_BILLING !== 'false')
    );
  }

  function applySecurityHeaders(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' https://checkout.razorpay.com",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
        "frame-src https://api.razorpay.com https://checkout.stripe.com",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  }

  const server = http.createServer(async (req, res) => {
    const reqStartedMs = performance.now();
    const requestId = resolveRequestId(req.headers['x-request-id']);
    res.setHeader('X-Request-Id', requestId);

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    const clientIp = resolveClientIp(req, env);

    if (pathname.startsWith('/api/')) {
      res.on('finish', () => {
        const durationMs = Number((performance.now() - reqStartedMs).toFixed(2));
        const status = res.statusCode || 200;
        metrics.recordRequest({
          requestId,
          method: req.method,
          path: pathname,
          status,
          durationMs,
        });
        emitStructuredLog(
          {
            level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
            engine: 'sqlite',
            environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
            requestId,
            method: req.method,
            path: pathname,
            status,
            durationMs,
          },
          env
        );
      });
    }

    applySecurityHeaders(req, res);

    // Tight CORS support: never combine wildcard '*' with Access-Control-Allow-Credentials: true
    const reqOriginHeader = req.headers.origin ? String(req.headers.origin).trim() : '';
    const configuredOrigins = String(env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== '*');
    const fallbackOrigin = resolveRequestOrigin(req, configuredBaseUrl);
    const resolvedCorsOrigin =
      reqOriginHeader && (configuredOrigins.includes(reqOriginHeader) || reqOriginHeader === fallbackOrigin)
        ? reqOriginHeader
        : configuredOrigins[0] || fallbackOrigin;
    res.setHeader('Access-Control-Allow-Origin', resolvedCorsOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Household-Sync-Key, X-Operator-Key, X-Request-Id'
    );
    res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Dynamic robots.txt & sitemap.xml so Search Console gets live domain canonicals
    if (req.method === 'GET' && pathname === '/robots.txt') {
      const origin = resolveRequestOrigin(req, configuredBaseUrl);
      const robots = `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(robots);
      return;
    }

    if (req.method === 'GET' && pathname === '/sitemap.xml') {
      const origin = resolveRequestOrigin(req, configuredBaseUrl);
      const today = new Date().toISOString().slice(0, 10);
      const urlNodes = PUBLIC_SITEMAP_PATHS.map((p) => {
        const prio = p === '/' ? '1.0' : p === '/pricing' || p === '/calculators' ? '0.9' : '0.6';
        return `  <url>\n    <loc>${escapeHtmlAttr(origin + p)}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${prio}</priority>\n  </url>`;
      }).join('\n');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
      res.writeHead(200, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(xml);
      return;
    }

    // Webhooks must read exact raw body BEFORE JSON parsing to verify HMAC signatures
    if (req.method === 'POST' && pathname === '/api/webhooks/razorpay') {
      try {
        const rawBody = await readRawBody(req, 512 * 1024);
        const signature = req.headers['x-razorpay-signature'];
        const secret = env.RAZORPAY_WEBHOOK_SECRET || '';
        if (!verifyRazorpayWebhookSignature({ rawBody, signature, secret })) {
          sendJson(res, 401, { error: 'INVALID_WEBHOOK_SIGNATURE' });
          return;
        }
        const event = JSON.parse(rawBody || '{}');
        const payment = event?.payload?.payment?.entity;
        const notes = payment?.notes || event?.payload?.order?.entity?.notes || {};
        const householdId = notes.householdId;
        const tier = notes.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = notes.billingCycle === 'monthly' ? 'monthly' : 'yearly';
        if (householdId && (event.event === 'payment.captured' || event.event === 'order.paid')) {
          const pendingOrder = payment?.order_id ? store.getPendingOrder(payment.order_id) : null;
          const paidAmount = Number(payment?.amount || 0);
          if (pendingOrder && pendingOrder.householdId !== householdId) {
            sendJson(res, 403, { error: 'ORDER_HOUSEHOLD_MISMATCH' });
            return;
          }
          if (pendingOrder && paidAmount > 0 && paidAmount < Number(pendingOrder.amountMinor || 0)) {
            sendJson(res, 400, { error: 'ORDER_AMOUNT_MISMATCH' });
            return;
          }
          const effectiveTier = pendingOrder ? pendingOrder.planTier : tier;
          const effectiveCycle = pendingOrder ? pendingOrder.billingCycle : billingCycle;
          const currentHh = store.getHousehold(householdId);
          const expiresAt = computePlanExpiryIso(effectiveCycle, currentHh?.planExpiresAt);
          store.updateHouseholdBilling(householdId, {
            planTier: effectiveTier,
            planStatus: 'active',
            billingCycle: effectiveCycle,
            planExpiresAt: expiresAt,
            billingProvider: 'razorpay',
          });
          store.recordInvoice({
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
          broadcastEvent(householdId, 'billing_updated', { planTier: effectiveTier });
        } else if (householdId && event.event === 'payment.failed') {
          store.recordInvoiceOutcome({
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
          store.refundHouseholdPayment(householdId, null, { skipWindowCheck: true });
          broadcastEvent(householdId, 'billing_updated', { planTier: 'free' });
        }
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, err?.statusCode || 400, { error: err?.message || 'WEBHOOK_ERROR' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/webhooks/stripe') {
      try {
        const rawBody = await readRawBody(req, 512 * 1024);
        const sigHeader = req.headers['stripe-signature'];
        const secret = env.STRIPE_WEBHOOK_SECRET || '';
        if (!verifyStripeWebhookSignature({ rawBody, signatureHeader: sigHeader, secret })) {
          sendJson(res, 401, { error: 'INVALID_WEBHOOK_SIGNATURE' });
          return;
        }
        const event = JSON.parse(rawBody || '{}');
        const obj = event?.data?.object || {};
        const householdId = obj.client_reference_id || obj.metadata?.householdId;
        const tier = obj.metadata?.tier === 'advisor' ? 'advisor' : 'plus';
        const billingCycle = obj.metadata?.billingCycle === 'monthly' ? 'monthly' : 'yearly';

        if (householdId && event.type === 'checkout.session.completed') {
          if (obj.payment_status && obj.payment_status !== 'paid') {
            sendJson(res, 200, { ok: true, ignored: 'payment_not_settled' });
            return;
          }
          const currentHh = store.getHousehold(householdId);
          const expiresAt = computePlanExpiryIso(billingCycle, currentHh?.planExpiresAt);
          store.updateHouseholdBilling(householdId, {
            planTier: tier,
            planStatus: 'active',
            billingCycle,
            planExpiresAt: expiresAt,
            billingProvider: 'stripe',
          });
          store.recordInvoice({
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
          broadcastEvent(householdId, 'billing_updated', { planTier: tier });
        } else if (householdId && event.type === 'customer.subscription.deleted') {
          store.updateHouseholdBilling(householdId, {
            planTier: 'free',
            planStatus: 'canceled',
          });
          broadcastEvent(householdId, 'billing_updated', { planTier: 'free' });
        } else if (householdId && event.type === 'charge.refunded') {
          store.refundHouseholdPayment(householdId, null, { skipWindowCheck: true });
          broadcastEvent(householdId, 'billing_updated', { planTier: 'free' });
        } else if (householdId && event.type === 'payment_intent.payment_failed') {
          store.recordInvoiceOutcome({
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
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, err?.statusCode || 400, { error: err?.message || 'WEBHOOK_ERROR' });
      }
      return;
    }

    if (pathname.startsWith('/api/')) {
      try {
        if (req.method === 'GET' && pathname === '/api/health') {
          const session = resolveSession(req);
          if (!session && syncKey && req.headers['x-household-sync-key'] !== syncKey) {
            sendJson(res, 401, { error: 'UNAUTHORIZED' });
            return;
          }
          const hhId = session?.householdId || 'default';
          const meta = store.getHouseholdRevisionMeta(hhId);
          sendJson(res, 200, {
            ok: true,
            status: 'healthy',
            engine: 'sqlite',
            storage: 'sqlite',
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
          return;
        }

        if (req.method === 'GET' && pathname === '/api/health/ready') {
          const probeStarted = performance.now();
          const migrations = store.getAppliedMigrations();
          const latestVersion =
            migrations.length > 0 ? Number(migrations[migrations.length - 1].version) : 0;
          const ready = latestVersion >= NORMALIZED_SCHEMA_VERSION;
          sendJson(res, ready ? 200 : 503, {
            ok: ready,
            ready,
            engine: 'sqlite',
            storage: 'sqlite',
            environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
            schemaVersion: latestVersion,
            expectedSchemaVersion: NORMALIZED_SCHEMA_VERSION,
            dbLatencyMs: Number((performance.now() - probeStarted).toFixed(2)),
            requestId,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/telemetry/errors') {
          if (!isAllowedTelemetryOrigin(req)) {
            sendJson(res, 403, { error: 'INVALID_ORIGIN' });
            return;
          }
          if (!checkRateLimit(`telemetry:${clientIp}`, 25, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const body = await readJsonBody(req, 32 * 1024);
          const recorded = metrics.recordClientError({
            requestId,
            message: body?.message,
            stack: body?.stack,
            pagePath: body?.pagePath,
            appVersion: body?.appVersion,
            userAgent: req.headers['user-agent'] || null,
          });
          const sig = `${recorded.pagePath || ''}:${String(recorded.message || '').slice(0, 120)}`;
          const shouldForward = shouldForwardTelemetrySignature(sig, 30_000);
          emitStructuredLog(
            {
              level: 'error',
              engine: 'sqlite',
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
            void forwardToSentryEnvelope({
              dsn: env.SENTRY_DSN,
              environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
              event: {
                level: 'error',
                engine: 'sqlite',
                source: body?.source || 'client',
                requestId,
                message: recorded.message,
                stack: recorded.stack,
                pagePath: recorded.pagePath,
              },
              fetchImpl,
            });
          }
          sendJson(res, 202, {
            ok: true,
            id: recorded.id,
            redacted: true,
            deduplicated: !shouldForward,
          });
          return;
        }

        // Public invite inspection before signup
        if (req.method === 'GET' && pathname.startsWith('/api/invites/')) {
          const code = decodeURIComponent(pathname.slice('/api/invites/'.length));
          const inv = store.getInviteByCode(code);
          if (!inv || !inv.valid) {
            sendJson(res, 404, { error: 'INVITE_INVALID_OR_EXPIRED' });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            invite: {
              code: inv.code,
              householdName: inv.householdName,
              role: inv.role,
              invitedEmail: inv.invitedEmail,
              expiresAt: inv.expiresAt,
            },
          });
          return;
        }

        // Auth Routes
        if (req.method === 'POST' && pathname === '/api/auth/signup') {
          if (!checkRateLimit(`signup:${clientIp}`, 25, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const body = await readJsonBody(req, 64 * 1024);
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
            sendJson(res, 400, { error: 'INVALID_SIGNUP_FIELDS' });
            return;
          }
          const created = store.createUser({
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
            sendJson(res, 400, { error: 'INVITE_INVALID_OR_EXPIRED' });
            return;
          }
          if (created.exists) {
            sendJson(res, 409, { error: 'EMAIL_EXISTS' });
            return;
          }
          sendJson(
            res,
            200,
            { ok: true, session: sanitizeSessionForJson(created.session) },
            { 'Set-Cookie': formatSessionCookie(req, created.session.token) }
          );
          return;
        }

        if (req.method === 'POST' && pathname === '/api/auth/login') {
          if (!checkRateLimit(`login:${clientIp}`, 35, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const body = await readJsonBody(req, 64 * 1024);
          const email = String(body?.email ?? '').trim().toLowerCase();
          if (email && !checkRateLimit(`login-email:${email}`, 15, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const password = String(body?.password ?? '');
          const verified = store.verifyUserLogin(email, password);
          if (!verified) {
            sendJson(res, 401, { error: 'INVALID_CREDENTIALS' });
            return;
          }
          sendJson(
            res,
            200,
            { ok: true, session: sanitizeSessionForJson(verified) },
            { 'Set-Cookie': formatSessionCookie(req, verified.token) }
          );
          return;
        }

        if (req.method === 'GET' && pathname === '/api/auth/me') {
          const session = resolveSession(req);
          const googleOAuthConfigured = getGoogleOAuthConfig(env).configured;
          if (!session) {
            sendJson(res, 200, {
              authenticated: false,
              session: null,
              googleOAuthConfigured,
            });
            return;
          }
          sendJson(res, 200, {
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
          return;
        }

        if (req.method === 'GET' && pathname === '/api/auth/google/start') {
          if (!checkRateLimit(`oauth-start:${clientIp}`, 30, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const oauth = getGoogleOAuthConfig(env);
          if (!oauth.configured) {
            sendRedirect(res, '/?authError=google_not_configured');
            return;
          }
          const mode = url.searchParams.get('mode') || 'signin';
          const inviteCode = url.searchParams.get('invite') || '';
          const nextPlan = url.searchParams.get('plan') || '';
          const origin = resolveRequestOrigin(req, configuredBaseUrl);
          const redirectUri =
            String(env.GOOGLE_REDIRECT_URI || '').trim() || `${origin}/api/auth/google/callback`;
          const state = await buildGoogleState({
            secret: oauth.stateSecret,
            mode,
            inviteCode,
            nextPlan,
          });
          const oauthNonce = extractGoogleStateNonce(state);
          sendRedirect(
            res,
            buildGoogleAuthorizeUrl({
              clientId: oauth.clientId,
              redirectUri,
              state,
            }),
            { 'Set-Cookie': formatOAuthNonceCookie(req, oauthNonce, 600) }
          );
          return;
        }

        if (req.method === 'GET' && pathname === '/api/auth/google/callback') {
          if (!checkRateLimit(`oauth-callback:${clientIp}`, 30, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          const oauth = getGoogleOAuthConfig(env);
          const clearNonceHeader = { 'Set-Cookie': formatOAuthNonceCookie(req, '', 0) };
          const errParam = url.searchParams.get('error');
          if (errParam) {
            const authErr = errParam === 'access_denied' ? 'google_cancelled' : 'google_oauth_failed';
            sendRedirect(res, `/?authError=${authErr}`, clearNonceHeader);
            return;
          }
          if (!oauth.configured) {
            sendRedirect(res, '/?authError=google_not_configured', clearNonceHeader);
            return;
          }
          const state = url.searchParams.get('state') || '';
          const code = url.searchParams.get('code') || '';
          const cookies = parseCookies(req);
          const expectedNonce = String(cookies[OAUTH_NONCE_COOKIE_NAME] || '');
          const stateCheck = await verifyGoogleState({
            secret: oauth.stateSecret,
            state,
            expectedNonce,
          });
          if (!stateCheck.ok) {
            sendRedirect(res, `/?authError=${encodeURIComponent(stateCheck.error)}`, clearNonceHeader);
            return;
          }
          if (!code) {
            sendRedirect(res, '/?authError=google_token_exchange_failed', clearNonceHeader);
            return;
          }
          try {
            const origin = resolveRequestOrigin(req, configuredBaseUrl);
            const redirectUri =
              String(env.GOOGLE_REDIRECT_URI || '').trim() || `${origin}/api/auth/google/callback`;
            const profile = await exchangeGoogleCode({
              code,
              clientId: oauth.clientId,
              clientSecret: oauth.clientSecret,
              redirectUri,
              fetchImpl,
            });
            const userRes = store.upsertGoogleUser({
              email: profile.email,
              name: profile.name,
              googleSub: profile.sub,
              avatarUrl: profile.picture,
              inviteCode: stateCheck.inviteCode,
              emailVerified: profile.email_verified,
            });
            const { token } = store.createSession({
              userId: userRes.userId,
              householdId: userRes.householdId,
              role: userRes.role,
            });
            const qs = new URLSearchParams({ oauth: 'ok' });
            if (userRes.isNewUser) qs.set('oauthNew', '1');
            if (stateCheck.nextPlan) qs.set('postAuthPlan', stateCheck.nextPlan);
            sendRedirect(res, `/?${qs.toString()}`, {
              'Set-Cookie': [
                formatSessionCookie(req, token),
                formatOAuthNonceCookie(req, '', 0),
              ],
            });
          } catch (err) {
            const authErr = String(err?.code || 'google_oauth_failed');
            sendRedirect(res, `/?authError=${encodeURIComponent(authErr)}`, clearNonceHeader);
          }
          return;
        }

        if (req.method === 'POST' && pathname === '/api/auth/logout') {
          const token = extractSessionToken(req);
          if (token) store.deleteSessionByToken(token);
          sendJson(
            res,
            200,
            { ok: true },
            { 'Set-Cookie': formatSessionCookie(req, '', 0) }
          );
          return;
        }

        if (req.method === 'POST' && pathname === '/api/auth/change-password') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          const body = await readJsonBody(req, 16 * 1024);
          const curPw = String(body?.currentPassword ?? '');
          const nextPw = String(body?.newPassword ?? '');
          if (nextPw.length < 6) {
            sendJson(res, 400, { error: 'PASSWORD_TOO_SHORT' });
            return;
          }
          const resPw = store.rotateUserPassword(session.userId, curPw, nextPw);
          if (!resPw.ok) {
            sendJson(res, 401, { error: resPw.error });
            return;
          }
          const { token } = store.createSession({
            userId: session.userId,
            householdId: session.householdId,
            role: session.role,
          });
          sendJson(
            res,
            200,
            { ok: true },
            { 'Set-Cookie': formatSessionCookie(req, token) }
          );
          return;
        }

        if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
          const body = await readJsonBody(req, 16 * 1024);
          const email = String(body?.email ?? '').trim().toLowerCase();
          if (!email.includes('@')) {
            sendJson(res, 400, { error: 'INVALID_EMAIL' });
            return;
          }
          const created = store.createPasswordResetToken(email, 30);
          const delivery = env.RESEND_API_KEY ? 'email_queued' : 'email_not_configured';
          if (created && env.RESEND_API_KEY) {
            const origin = resolveRequestOrigin(req, configuredBaseUrl);
            const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(created.token)}`;
            const mail = buildPasswordResetEmail({ name: created.name, resetUrl });
            void sendTransactionalEmail({
              to: created.email,
              subject: mail.subject,
              html: mail.html,
              env,
            });
          }
          sendJson(res, 200, { ok: true, delivery });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
          const body = await readJsonBody(req, 16 * 1024);
          const token = String(body?.token ?? '').trim();
          const newPassword = String(body?.newPassword ?? '');
          if (newPassword.length < 6) {
            sendJson(res, 400, { error: 'PASSWORD_TOO_SHORT' });
            return;
          }
          const out = store.consumePasswordResetToken({ token, newPassword });
          if (!out.ok) {
            sendJson(res, 400, { error: out.error });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }

        if (req.method === 'DELETE' && pathname === '/api/account') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'admin') {
            sendJson(res, 403, { error: 'ADMIN_ONLY_DELETE_HOUSEHOLD' });
            return;
          }
          store.deleteHouseholdCascade(session.householdId);
          sendJson(
            res,
            200,
            { ok: true },
            { 'Set-Cookie': formatSessionCookie(req, '', 0) }
          );
          return;
        }

        // Household Invite Management (authenticated Admin)
        if (pathname === '/api/invites') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'admin') {
            sendJson(res, 403, { error: 'ADMIN_ONLY' });
            return;
          }
          if (req.method === 'GET') {
            sendJson(res, 200, { invites: store.listInvites(session.householdId) });
            return;
          }
          if (req.method === 'POST') {
            const body = await readJsonBody(req, 16 * 1024);
            const inv = store.createInvite({
              householdId: session.householdId,
              role: body?.role,
              invitedEmail: body?.email,
              createdByUserId: session.userId,
            });
            const origin = resolveRequestOrigin(req, configuredBaseUrl);
            const inviteUrl = `${origin}/invite?code=${encodeURIComponent(inv.code)}`;
            if (inv.invitedEmail && env.RESEND_API_KEY) {
              const mail = buildInviteEmail({
                householdName: session.householdName,
                role: inv.role,
                inviteUrl,
              });
              void sendTransactionalEmail({
                to: inv.invitedEmail,
                subject: mail.subject,
                html: mail.html,
                env,
              });
            }
            sendJson(res, 200, {
              ok: true,
              invite: inv,
              inviteUrl,
            });
            return;
          }
        }

        if (req.method === 'POST' && pathname === '/api/invites/accept') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          const body = await readJsonBody(req, 16 * 1024);
          const accepted = store.acceptInvite({
            code: body?.code,
            user: session,
            rawToken: session.token,
          });
          if (!accepted.ok) {
            sendJson(res, accepted.error === 'INVITE_EMAIL_MISMATCH' ? 403 : 400, {
              error: accepted.error || 'INVALID_OR_EXPIRED_INVITE',
            });
            return;
          }
          const extraHeaders = accepted.session?.token
            ? { 'Set-Cookie': formatSessionCookie(req, accepted.session.token) }
            : {};
          const safeAccepted = accepted.session
            ? { ...accepted, session: sanitizeSessionForJson(accepted.session) }
            : accepted;
          sendJson(res, 200, safeAccepted, extraHeaders);
          return;
        }

        // Advisor Multi-Client Routes & Household Owner Revocation
        if (req.method === 'GET' && pathname === '/api/advisor/clients') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'advisor') {
            sendJson(res, 403, { error: 'ADVISOR_ONLY' });
            return;
          }
          sendJson(res, 200, { clients: store.listAdvisorClients(session.userId) });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/advisor/switch') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'advisor') {
            sendJson(res, 403, { error: 'ADVISOR_ONLY' });
            return;
          }
          const body = await readJsonBody(req, 8 * 1024);
          const switched = store.switchAdvisorSessionHousehold(
            session.token,
            String(body?.householdId || '').trim(),
            session.userId
          );
          if (!switched.ok) {
            sendJson(res, 403, { error: switched.error || 'GRANT_REVOKED' });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            session: sanitizeSessionForJson(switched.session),
          });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/household/grants') {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'admin') {
            sendJson(res, 403, { error: 'ADMIN_ONLY' });
            return;
          }
          sendJson(res, 200, { grants: store.listHouseholdAdvisorGrants(session.householdId) });
          return;
        }

        if (req.method === 'POST' && pathname.startsWith('/api/household/grants/') && pathname.endsWith('/revoke')) {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (session.role !== 'admin') {
            sendJson(res, 403, { error: 'ADMIN_ONLY' });
            return;
          }
          const grantId = decodeURIComponent(
            pathname.slice('/api/household/grants/'.length, -'/revoke'.length)
          ).trim();
          const revoked = store.revokeAdvisorGrant(session.householdId, grantId, session.userId);
          if (!revoked.ok) {
            sendJson(res, 404, { error: 'GRANT_NOT_FOUND' });
            return;
          }
          broadcastEvent(session.householdId, 'grant_revoked', { grantId });
          sendJson(res, 200, revoked);
          return;
        }

        if (
          pathname === '/api/operator/metrics' ||
          pathname === '/api/operator/cases' ||
          pathname.startsWith('/api/operator/cases/')
        ) {
          const operatorSecret = String(env.OPERATOR_API_KEY || '').trim();
          if (!operatorSecret) {
            sendJson(res, 503, { error: 'OPERATOR_API_NOT_CONFIGURED' });
            return;
          }
          const supplied = String(req.headers['x-operator-key'] || '').trim();
          const [expectedHash, suppliedHash] = await Promise.all([
            sha256Hex(operatorSecret),
            sha256Hex(supplied),
          ]);
          if (!supplied || !safeHexEqual(suppliedHash, expectedHash)) {
            sendJson(res, 401, { error: 'UNAUTHORIZED_OPERATOR' });
            return;
          }
          if (req.method === 'GET' && pathname === '/api/operator/metrics') {
            sendJson(res, 200, { ok: true, metrics: metrics.getSnapshot(), requestId });
            return;
          }
          if (req.method === 'GET' && pathname === '/api/operator/cases') {
            const statusFilter = url.searchParams.get('status');
            sendJson(res, 200, { ok: true, cases: store.listSupportCases(statusFilter) });
            return;
          }
          if (req.method === 'PATCH' && pathname.startsWith('/api/operator/cases/')) {
            const caseId = decodeURIComponent(pathname.slice('/api/operator/cases/'.length)).trim();
            const body = await readJsonBody(req, 16 * 1024);
            const updated = store.updateSupportCase(caseId, {
              status: body?.status,
              operatorNote: body?.operatorNote,
              actor: 'operator',
            });
            if (!updated) {
              sendJson(res, 404, { error: 'CASE_NOT_FOUND' });
              return;
            }
            sendJson(res, 200, { ok: true, supportCase: updated });
            return;
          }
        }

        if (pathname === '/api/feedback') {
          const session = resolveSession(req);
          if (req.method === 'GET') {
            if (!session) {
              sendJson(res, 401, { error: 'AUTH_REQUIRED' });
              return;
            }
            sendJson(res, 200, { feedback: store.listFeedback(session.householdId) });
            return;
          }
          if (req.method === 'POST') {
            const body = await readJsonBody(req, 32 * 1024);
            const message = String(body?.message ?? '').trim();
            if (message.length < 4) {
              sendJson(res, 400, { error: 'FEEDBACK_TOO_SHORT' });
              return;
            }
            const category = String(body?.category ?? 'general').trim();
            const userEmail = session?.email || (body?.email ? String(body.email).trim() : null);
            const userName = session?.name || (body?.name ? String(body.name).trim() : 'Guest User');
            const supportCase = store.createSupportCase({
              householdId: session?.householdId ?? null,
              userId: session?.userId ?? null,
              category,
              message,
              appVersion: body?.appVersion ? String(body.appVersion) : '1.0.0',
              pagePath: body?.pageView ? String(body.pageView) : null,
            });
            const saved = store.saveFeedback({
              householdId: session?.householdId ?? null,
              userId: session?.userId ?? null,
              userEmail,
              userName,
              category,
              message: supportCase.messageRedacted,
              pageView: body?.pageView ? String(body.pageView) : null,
            });
            if (env.RESEND_API_KEY) {
              const mail = buildFeedbackAlertEmail({
                userName,
                userEmail,
                category: `${category} (${supportCase.refCode})`,
                message: supportCase.messageRedacted,
                pageView: body?.pageView,
              });
              void sendTransactionalEmail({
                to: env.SUPPORT_ALERT_EMAIL || 'shalinpatel1102@gmail.com',
                replyTo: userEmail || undefined,
                subject: mail.subject,
                html: mail.html,
                env,
              });
            }
            sendJson(res, 200, {
              ok: true,
              id: saved.id,
              refCode: supportCase.refCode,
              redacted: true,
            });
            return;
          }
        }

        // Billing & Subscriptions Routes (authenticated)
        if (pathname.startsWith('/api/billing/')) {
          const session = resolveSession(req);
          if (!session) {
            sendJson(res, 401, { error: 'AUTH_REQUIRED' });
            return;
          }
          if (!checkRateLimit(`billing:${session.householdId}`, 30, 60_000)) {
            sendJson(res, 429, { error: 'RATE_LIMITED' });
            return;
          }
          if (session.role === 'dependent') {
            sendJson(res, 403, { error: 'BILLING_RESTRICTED' });
            return;
          }
          if (session.role === 'advisor' || session.isCrossHousehold) {
            if (!store.hasActiveAdvisorGrant(session.householdId, session.userId)) {
              sendJson(res, 403, { error: 'GRANT_REVOKED' });
              return;
            }
            if (req.method !== 'GET') {
              sendJson(res, 403, { error: 'ADVISOR_READ_ONLY' });
              return;
            }
          }

          if (req.method === 'GET' && pathname === '/api/billing/invoices') {
            sendJson(res, 200, {
              household: store.getHousehold(session.householdId),
              invoices: store.listInvoices(session.householdId),
            });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/trial') {
            const hh = store.getHousehold(session.householdId);
            if (hh?.trialEndsAt) {
              sendJson(res, 409, { error: 'TRIAL_ALREADY_USED' });
              return;
            }
            const trialEndsAt = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
            const updated = store.updateHouseholdBilling(session.householdId, {
              planTier: 'plus',
              planStatus: 'trialing',
              trialEndsAt,
            });
            broadcastEvent(session.householdId, 'billing_updated', { planTier: 'plus' });
            sendJson(res, 200, { ok: true, household: updated });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/validate-promo') {
            const body = await readJsonBody(req, 16 * 1024);
            const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
            const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
            const currency = body?.currency === 'USD' ? 'USD' : 'INR';
            const pricing = getPlanPriceMinor(tier, currency, billingCycle);
            const promo = pricing
              ? resolvePromoDiscount({
                  promoCode: body?.promoCode,
                  amountMinor: pricing.amountMinor,
                  currency: pricing.currency,
                  env,
                })
              : { valid: false };
            if (!promo.valid) {
              sendJson(res, 404, { error: 'INVALID_PROMO_CODE' });
              return;
            }
            sendJson(res, 200, { ok: true, promo });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/checkout') {
            const body = await readJsonBody(req, 32 * 1024);
            const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
            const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
            const currency = body?.currency === 'USD' ? 'USD' : 'INR';
            const origin = resolveRequestOrigin(req, configuredBaseUrl);
            const checkout = await createGatewayCheckout({
              householdId: session.householdId,
              userEmail: session.email,
              tier,
              billingCycle,
              currency,
              gstNumber: body?.gstNumber ? String(body.gstNumber).trim() : '',
              promoCode: body?.promoCode ? String(body.promoCode).trim() : '',
              baseUrl: origin,
              env,
            });
            if (checkout.orderId) {
              store.savePendingOrder({
                orderId: checkout.orderId,
                householdId: session.householdId,
                provider: checkout.provider,
                planTier: checkout.tier,
                billingCycle: checkout.billingCycle,
                currency: checkout.currency,
                amountMinor: checkout.amountMinor,
              });
            }
            sendJson(res, 200, { ok: true, checkout });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/razorpay/verify') {
            const body = await readJsonBody(req, 32 * 1024);
            const orderId = String(body?.razorpay_order_id ?? '');
            const paymentId = String(body?.razorpay_payment_id ?? '');
            const signature = String(body?.razorpay_signature ?? '');
            const secret = env.RAZORPAY_KEY_SECRET || '';
            if (!verifyRazorpayPaymentSignature({ orderId, paymentId, signature, secret })) {
              sendJson(res, 401, { error: 'INVALID_PAYMENT_SIGNATURE' });
              return;
            }
            const pendingOrder = store.getPendingOrder(orderId);
            if (pendingOrder && pendingOrder.householdId !== session.householdId) {
              sendJson(res, 403, { error: 'ORDER_HOUSEHOLD_MISMATCH' });
              return;
            }
            if (!pendingOrder && env.NODE_ENV !== 'test' && env.ALLOW_TEST_BILLING !== 'true') {
              sendJson(res, 404, { error: 'ORDER_NOT_FOUND' });
              return;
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
            const currentHh = store.getHousehold(session.householdId);
            const expiresAt = computePlanExpiryIso(billingCycle, currentHh?.planExpiresAt);
            const updated = store.updateHouseholdBilling(session.householdId, {
              planTier: tier,
              planStatus: 'active',
              billingCycle,
              planExpiresAt: expiresAt,
              billingProvider: 'razorpay',
            });
            store.recordInvoice({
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
            broadcastEvent(session.householdId, 'billing_updated', { planTier: tier });
            sendJson(res, 200, { ok: true, household: updated });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/sandbox/complete') {
            if (!allowSandboxBilling()) {
              sendJson(res, 403, { error: 'SANDBOX_BILLING_DISABLED' });
              return;
            }
            const body = await readJsonBody(req, 32 * 1024);
            const tier = body?.tier === 'advisor' ? 'advisor' : 'plus';
            const billingCycle = body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
            const currency = body?.currency === 'USD' ? 'USD' : 'INR';
            const price = getPlanPriceMinor(tier, currency, billingCycle);
            const expiresAt = computePlanExpiryIso(billingCycle);
            const updated = store.updateHouseholdBilling(session.householdId, {
              planTier: tier,
              planStatus: 'active',
              billingCycle,
              planExpiresAt: expiresAt,
              billingProvider: currency === 'INR' ? 'razorpay' : 'stripe',
            });
            store.recordInvoice({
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
            broadcastEvent(session.householdId, 'billing_updated', { planTier: tier });
            sendJson(res, 200, { ok: true, household: updated });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/sandbox-outcome') {
            if (!allowSandboxBilling()) {
              sendJson(res, 403, { error: 'SANDBOX_BILLING_DISABLED' });
              return;
            }
            const body = await readJsonBody(req, 32 * 1024);
            const outcome = String(body?.outcome || '').trim().toLowerCase();
            if (!['pending', 'failed', 'cancelled', 'captured'].includes(outcome)) {
              sendJson(res, 400, { error: 'INVALID_SANDBOX_OUTCOME' });
              return;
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
            store.recordInvoiceOutcome({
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
            let household = store.getHousehold(session.householdId);
            if (outcome === 'captured') {
              const expiresAt = computePlanExpiryIso(billingCycle);
              household = store.updateHouseholdBilling(session.householdId, {
                planTier: tier,
                planStatus: 'active',
                billingCycle,
                planExpiresAt: expiresAt,
                billingProvider: currency === 'INR' ? 'razorpay' : 'stripe',
              });
              broadcastEvent(session.householdId, 'billing_updated', { planTier: tier });
            }
            sendJson(res, 200, {
              ok: true,
              outcome,
              status: statusMap[outcome],
              household,
            });
            return;
          }

          if (req.method === 'POST' && pathname === '/api/billing/refund') {
            if (session.role !== 'admin') {
              sendJson(res, 403, { error: 'ADMIN_ONLY' });
              return;
            }
            const body = await readJsonBody(req, 16 * 1024);
            const requestedInvoiceId = body?.invoiceId ? String(body.invoiceId) : null;
            const preview = store.refundHouseholdPayment(session.householdId, requestedInvoiceId, {
              maxWindowDays: 7,
              dryRun: true,
            });
            if (!preview.ok) {
              sendJson(res, 400, { error: preview.error || 'NO_REFUNDABLE_PAYMENT' });
              return;
            }
            if (preview.alreadyRefunded) {
              sendJson(res, 200, {
                ok: true,
                alreadyRefunded: true,
                refundedInvoiceId: preview.refundedInvoiceId,
                household: preview.household,
              });
              return;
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
                fetchImpl,
              });
              if (!gwRes.ok) {
                sendJson(res, 502, {
                  error: 'GATEWAY_REFUND_FAILED',
                  detail: gwRes.error,
                });
                return;
              }
              gatewayRefundId = gwRes.refundId;
              targetStatus = 'refund_pending';
            }

            const resRefund = store.refundHouseholdPayment(
              session.householdId,
              inv?.id ?? requestedInvoiceId,
              { maxWindowDays: 7, targetStatus }
            );
            if (!resRefund.ok) {
              sendJson(res, 400, { error: resRefund.error || 'NO_REFUNDABLE_PAYMENT' });
              return;
            }
            broadcastEvent(session.householdId, 'billing_updated', { planTier: 'free' });
            sendJson(res, 200, {
              ok: true,
              alreadyRefunded: Boolean(resRefund.alreadyRefunded),
              refundedInvoiceId: resRefund.refundedInvoiceId,
              status: resRefund.status || targetStatus,
              ...(gatewayRefundId ? { gatewayRefundId } : {}),
              household: resRefund.household,
            });
            return;
          }
        }

        // Tenant-Scoped Sync Routes
        const tenant = resolveDataTenant(req);
        if (!tenant.ok) {
          sendJson(res, tenant.statusCode, { error: tenant.error });
          return;
        }
        const { householdId, role, session } = tenant;

        if (req.method === 'GET' && pathname === '/api/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          const snap = store.getSnapshot(householdId);
          res.write(`event: connected\ndata: ${JSON.stringify({ revision: snap.revision })}\n\n`);
          let set = sseChannels.get(householdId);
          if (!set) {
            set = new Set();
            sseChannels.set(householdId, set);
          }
          set.add(res);
          req.on('close', () => {
            set.delete(res);
            if (set.size === 0) sseChannels.delete(householdId);
          });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/state') {
          const snap = store.getSnapshot(householdId);
          sendJson(res, 200, {
            ...snap,
            state: sanitizeStateForRole(snap.state, role, session?.memberId),
          });
          return;
        }

        if (req.method === 'PUT' && pathname === '/api/state') {
          if (session && role === 'advisor') {
            sendJson(res, 403, { error: 'ADVISOR_READ_ONLY' });
            return;
          }
          const body = await readJsonBody(req, 6 * 1024 * 1024);
          const validation = validateStatePayload(body?.state);
          if (!validation.ok) {
            sendJson(res, 400, { error: validation.error, detail: validation.detail });
            return;
          }

          let nextState = body.state;
          if (session && role === 'dependent') {
            const existing = store.getSnapshot(householdId)?.state;
            if (existing) {
              nextState = mergeDependentStateUpdate(existing, body.state, session.memberId);
            }
          }

          const result = store.updateSnapshot({
            householdId,
            baseRevision: Number(body.baseRevision ?? 0),
            state: nextState,
            actor: body.actor,
            auditEntry: body.auditEntry,
            force: Boolean(body.force),
          });

          if (result.conflict) {
            sendJson(res, 409, {
              error: 'SYNC_CONFLICT',
              serverRevision: result.snapshot.revision,
              serverState: sanitizeStateForRole(result.snapshot.state, role, session?.memberId),
              updatedAt: result.snapshot.updatedAt,
              activity: result.snapshot.activity,
            });
            return;
          }

          broadcastEvent(householdId, 'state_updated', {
            revision: result.revision,
            updatedAt: result.updatedAt,
            actorMemberId: body.actor?.memberId ?? null,
            actorName: body.actor?.memberName ?? null,
            clientId: body.clientId ?? null,
          });

          sendJson(res, 200, {
            revision: result.revision,
            updatedAt: result.updatedAt,
            activity: result.activity,
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/sync/delta') {
          const body = await readJsonBody(req, 2 * 1024 * 1024);
          const deltaPayload = body?.delta ?? {
            upserts: body?.upserts ?? {},
            deletes: body?.deletes ?? {},
            ...(body?.settings !== undefined ? { settings: body.settings } : {}),
            ...(body?.emergencyInfo !== undefined ? { emergencyInfo: body.emergencyInfo } : {}),
            ...(body?.emergencyDeleted ? { emergencyDeleted: true } : {}),
          };
          const validation = validateDeltaPayload(deltaPayload);
          if (!validation.ok) {
            sendJson(res, 400, { error: validation.error, detail: validation.detail });
            return;
          }
          const guard = guardDeltaForRole(
            deltaPayload,
            session ? role : 'admin',
            session?.memberId ?? null
          );
          if (!guard.ok) {
            sendJson(res, guard.statusCode || 403, { error: guard.error });
            return;
          }
          const result = store.applyDeltaSync({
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
          if (result.appliedCount > 0) {
            broadcastEvent(householdId, 'state_updated', {
              revision: result.revision,
              updatedAt: result.updatedAt,
              actorMemberId: body?.actor?.memberId ?? null,
              actorName: body?.actor?.memberName ?? null,
              clientId: body?.clientId ?? null,
              mode: 'delta',
            });
          }
          sendJson(res, 200, {
            ...result,
            serverChanges: sanitizeChangesForRole(result.serverChanges, role, session?.memberId),
          });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/sync/changes') {
          const sinceRevision = Number(url.searchParams.get('sinceRevision') ?? 0);
          const changes = store.getChangesSince(householdId, sinceRevision);
          const sanitized = sanitizeChangesForRole(changes, role, session?.memberId);
          sendJson(res, 200, sanitized);
          return;
        }

        if (req.method === 'GET' && pathname === '/api/transactions') {
          const queryParams = Object.fromEntries(url.searchParams.entries());
          const searchRes = store.searchTransactions(
            householdId,
            queryParams,
            role,
            session?.memberId ?? null
          );
          sendJson(res, 200, searchRes);
          return;
        }

        if (req.method === 'GET' && pathname === '/api/receipts') {
          const receiptScope = session ? { role, memberId: session.memberId } : null;
          sendJson(res, 200, { receipts: store.listReceiptsMeta(householdId, receiptScope) });
          return;
        }

        if (pathname.startsWith('/api/receipts/')) {
          const id = decodeURIComponent(pathname.slice('/api/receipts/'.length));
          if (!id) {
            sendJson(res, 400, { error: 'MISSING_RECEIPT_ID' });
            return;
          }
          const receiptScope = session ? { role, memberId: session.memberId } : null;

          if (req.method === 'GET') {
            const rec = store.getReceipt(id, householdId, receiptScope);
            if (!rec) {
              sendJson(res, 404, { error: 'NOT_FOUND' });
              return;
            }
            sendJson(res, 200, rec);
            return;
          }

          if (req.method === 'PUT') {
            if (session && role === 'advisor') {
              sendJson(res, 403, { error: 'ADVISOR_READ_ONLY' });
              return;
            }
            const body = await readJsonBody(req, 12 * 1024 * 1024);
            if (!body || typeof body.dataUrl !== 'string') {
              sendJson(res, 400, { error: 'INVALID_RECEIPT_PAYLOAD' });
              return;
            }
            store.saveReceipt(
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
            sendJson(res, 200, { ok: true, id });
            return;
          }

          if (req.method === 'DELETE') {
            if (session && role === 'advisor') {
              sendJson(res, 403, { error: 'ADVISOR_READ_ONLY' });
              return;
            }
            store.deleteReceipt(id, householdId, receiptScope);
            sendJson(res, 200, { ok: true, id });
            return;
          }
        }

        sendJson(res, 404, { error: 'API_ROUTE_NOT_FOUND' });
      } catch (err) {
        const status = err?.statusCode || 500;
        if (status >= 500 && env.SENTRY_DSN) {
          void forwardToSentryEnvelope({
            dsn: env.SENTRY_DSN,
            environment: env.ENVIRONMENT || env.NODE_ENV || 'production',
            event: {
              level: 'error',
              engine: 'sqlite',
              source: 'server',
              requestId,
              message: err?.message || 'INTERNAL_SERVER_ERROR',
              stack: err?.stack,
              pagePath: pathname,
            },
            fetchImpl,
          });
        }
        const isSafeCode =
          Boolean(err?.statusCode) &&
          typeof err?.message === 'string' &&
          /^[A-Z0-9_]+$/.test(err.message);
        sendJson(res, status, {
          error:
            status >= 500 && !isSafeCode ? 'INTERNAL_SERVER_ERROR' : err?.message || 'REQUEST_ERROR',
          requestId,
        });
      }
      return;
    }

    // Serve built static assets + SPA routes in production if dist/ exists
    if (fs.existsSync(distDir)) {
      const safeRelPath = path
        .normalize(pathname === '/' ? '/index.html' : pathname)
        .replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(distDir, safeRelPath);
      const isDirectAsset =
        filePath.startsWith(distDir) &&
        fs.existsSync(filePath) &&
        !fs.statSync(filePath).isDirectory();
      if (!isDirectAsset) {
        if (pathname.startsWith('/assets/')) {
          res.writeHead(404, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end('Asset Not Found');
          return;
        }
        filePath = path.join(distDir, 'index.html');
      }
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        const isImmutableAsset = pathname.startsWith('/assets/') && isDirectAsset;
        const cacheHeader = isImmutableAsset
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';

        if (ext === '.html') {
          const cleanPath = pathname.replace(/\/+$/, '') || '/';
          const isKnownRoute =
            KNOWN_NODE_SPA_PATHS.has(cleanPath) || cleanPath.startsWith('/app/');
          let html = fs.readFileSync(filePath, 'utf8');
          const origin = resolveRequestOrigin(req, configuredBaseUrl);
          const verificationTag = googleSiteVerification
            ? `\n    <meta name="google-site-verification" content="${escapeHtmlAttr(googleSiteVerification)}" />`
            : '';
          if (isKnownRoute) {
            html = html.replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '');
            const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(origin + cleanPath)}" />`;
            html = html.replace('</head>', `    ${canonicalTag}${verificationTag}\n  </head>`);
            res.writeHead(200, {
              'Content-Type': MIME_TYPES['.html'],
              'Cache-Control': 'no-cache',
            });
          } else {
            html = html
              .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
              .replace(
                /<meta\s+name=["']robots["'][^>]*>/i,
                '<meta name="robots" content="noindex, nofollow" />'
              );
            res.writeHead(404, {
              'Content-Type': MIME_TYPES['.html'],
              'Cache-Control': 'no-store',
              'X-Robots-Tag': 'noindex, nofollow',
            });
          }
          res.end(html);
          return;
        }

        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
          'Cache-Control': cacheHeader,
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Build the frontend with `npm run build` or run Vite dev server.');
  });

  const close = () =>
    new Promise((resolve) => {
      for (const clients of sseChannels.values()) {
        for (const client of clients) {
          try {
            client.end();
          } catch {
            // ignore
          }
        }
      }
      sseChannels.clear();
      server.close(() => {
        store.close();
        resolve();
      });
    });

  return { server, store, close };
}
