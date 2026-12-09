import { randomHex } from './billingCore.mjs';
import { redactSupportMessage } from './supportCore.mjs';

const SAFE_REQ_ID_RE = /^[A-Za-z0-9._-]{8,80}$/;

export function resolveRequestId(incomingHeader) {
  const trimmed = String(incomingHeader || '').trim();
  if (trimmed && SAFE_REQ_ID_RE.test(trimmed)) {
    return trimmed;
  }
  return `req_${Date.now().toString(36)}_${randomHex(5)}`;
}

export function redactTelemetryText(input) {
  if (!input) return '';
  const base = String(redactSupportMessage(String(input)));
  return base
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/hl_session=[^;\s)]+/gi, 'hl_session=[REDACTED_COOKIE]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_HANDLE]');
}

export function buildStructuredLogEntry({
  level = 'info',
  engine = 'sqlite',
  environment = 'production',
  requestId,
  method,
  path,
  status,
  durationMs,
  householdId = null,
  errorCode = null,
  message = null,
}) {
  return {
    timestamp: new Date().toISOString(),
    level,
    service: 'dhanora-api',
    environment,
    engine,
    requestId: requestId || resolveRequestId(''),
    ...(method ? { method } : {}),
    ...(path ? { path } : {}),
    ...(status !== undefined ? { status: Number(status) } : {}),
    ...(durationMs !== undefined ? { durationMs: Number(Number(durationMs).toFixed(2)) } : {}),
    ...(householdId ? { householdId } : {}),
    ...(errorCode ? { errorCode } : {}),
    ...(message ? { message: redactTelemetryText(message).slice(0, 500) } : {}),
  };
}

export function shouldEmitConsoleLogs(env = {}) {
  if (env.ENABLE_TEST_LOGS === 'true') return true;
  if (env.STRUCTURED_LOGS === 'false') return false;
  if (env.NODE_ENV === 'test') return false;
  return true;
}

export function emitStructuredLog(entry, env = {}, sink = console.log) {
  const formatted = buildStructuredLogEntry(entry);
  if (shouldEmitConsoleLogs(env)) {
    sink(JSON.stringify(formatted));
  }
  return formatted;
}

export function parseSentryDsn(dsn) {
  const raw = String(dsn || '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const publicKey = u.username;
    const segments = u.pathname.split('/').filter(Boolean);
    const projectId = segments[segments.length - 1];
    const pathPrefix = segments.slice(0, -1).join('/');
    if (!publicKey || !projectId || !u.host) return null;
    const envelopeUrl = `${u.protocol}//${u.host}${pathPrefix ? `/${pathPrefix}` : ''}/api/${projectId}/envelope/`;
    return {
      dsn: raw,
      publicKey,
      host: u.host,
      projectId,
      envelopeUrl,
    };
  } catch {
    return null;
  }
}

export async function forwardToSentryEnvelope({
  dsn,
  environment = 'production',
  release = 'dhanora@1.0.0',
  event,
  fetchImpl = globalThis.fetch,
}) {
  const parsed = parseSentryDsn(dsn);
  if (!parsed || typeof fetchImpl !== 'function') {
    return { sent: false, reason: 'DSN_NOT_CONFIGURED' };
  }

  const eventId = randomHex(16);
  const sentAt = new Date().toISOString();
  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: sentAt,
    dsn: parsed.dsn,
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: sentAt,
    platform: 'javascript',
    level: event?.level || 'error',
    environment,
    release,
    message: {
      formatted: redactTelemetryText(event?.message || 'Unhandled error').slice(0, 1000),
    },
    tags: {
      engine: event?.engine || 'edge',
      source: event?.source || 'server',
      ...(event?.tags || {}),
    },
    extra: {
      requestId: event?.requestId || null,
      pagePath: event?.pagePath || null,
      stackRedacted: event?.stack ? redactTelemetryText(event.stack).slice(0, 2000) : null,
    },
  });

  const body = `${envelopeHeader}\n${itemHeader}\n${payload}`;
  try {
    const res = await fetchImpl(parsed.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=dhanora-telemetry/1.0, sentry_key=${parsed.publicKey}`,
      },
      body,
    });
    return { sent: res.ok, status: res.status, eventId };
  } catch {
    return { sent: false, reason: 'NETWORK_ERROR', eventId };
  }
}

export function createMetricsCollector(engine = 'sqlite') {
  const startedAtMs = Date.now();
  let totalRequests = 0;
  const statusBuckets = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
  const latencies = [];
  const MAX_LATENCY_SAMPLES = 500;
  const recentErrors = [];
  const MAX_RECENT_ERRORS = 50;
  let clientCrashReports = 0;

  function recordRequest({ requestId, method, path, status, durationMs, errorCode }) {
    totalRequests += 1;
    const code = Number(status || 200);
    if (code >= 500) statusBuckets['5xx'] += 1;
    else if (code >= 400) statusBuckets['4xx'] += 1;
    else if (code >= 300) statusBuckets['3xx'] += 1;
    else statusBuckets['2xx'] += 1;

    const dur = Number(durationMs);
    if (Number.isFinite(dur) && dur >= 0) {
      if (latencies.length >= MAX_LATENCY_SAMPLES) {
        latencies.shift();
      }
      latencies.push(dur);
    }

    if (code >= 500) {
      if (recentErrors.length >= MAX_RECENT_ERRORS) {
        recentErrors.shift();
      }
      recentErrors.push({
        id: requestId || resolveRequestId(''),
        source: 'server',
        method,
        path,
        status: code,
        errorCode: errorCode || 'HTTP_500',
        timestamp: new Date().toISOString(),
      });
    }
  }

  function recordClientError({ requestId, message, stack, pagePath, appVersion, userAgent }) {
    clientCrashReports += 1;
    if (recentErrors.length >= MAX_RECENT_ERRORS) {
      recentErrors.shift();
    }
    const entry = {
      id: requestId || resolveRequestId(''),
      source: 'client',
      message: redactTelemetryText(message || 'Client runtime exception').slice(0, 400),
      stack: stack ? redactTelemetryText(stack).slice(0, 1200) : null,
      pagePath: pagePath ? String(pagePath).slice(0, 160) : null,
      appVersion: appVersion ? String(appVersion).slice(0, 40) : null,
      userAgent: userAgent ? String(userAgent).slice(0, 140) : null,
      timestamp: new Date().toISOString(),
    };
    recentErrors.push(entry);
    return entry;
  }

  function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(2));
  }

  function getSnapshot() {
    const sorted = [...latencies].sort((a, b) => a - b);
    const maxMs = sorted.length > 0 ? Number(sorted[sorted.length - 1].toFixed(2)) : 0;
    return {
      engine,
      uptimeSeconds: Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)),
      totalRequests,
      statusBuckets: { ...statusBuckets },
      clientCrashReports,
      latency: {
        samples: sorted.length,
        p50Ms: percentile(sorted, 50),
        p95Ms: percentile(sorted, 95),
        maxMs,
      },
      recentErrors: [...recentErrors].reverse(),
      timestamp: new Date().toISOString(),
    };
  }

  return {
    recordRequest,
    recordClientError,
    getSnapshot,
  };
}
