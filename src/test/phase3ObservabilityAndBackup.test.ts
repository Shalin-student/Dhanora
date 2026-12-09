// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import {
  buildStructuredLogEntry,
  parseSentryDsn,
  redactTelemetryText,
} from '../../server/edge/observability.mjs';
import { runBackupAndRestoreVerification } from '../../scripts/backup_and_verify.mjs';
import {
  createMockD1Database,
  onRequest,
  type MockD1Database,
} from './sqliteD1TestHelper.mjs';

describe('Phase 3 — Observability, Sentry Telemetry, Readiness Probes & Backup/Restore Verification', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  function startNodeServer(
    envOverrides: Record<string, string> = {},
    fetchImpl?: typeof fetch
  ) {
    const instance: SyncServerInstance = createSyncServer({
      dbPath: ':memory:',
      requireAuthForSync: true,
      disableRateLimit: true,
      fetchImpl,
      env: {
        NODE_ENV: 'test',
        ENVIRONMENT: 'staging',
        ALLOW_TEST_BILLING: 'true',
        ALLOW_LIVE_CHARGES: 'false',
        OPERATOR_API_KEY: 'op_metrics_key_777',
        ...envOverrides,
      },
    });
    return new Promise<{ baseUrl: string }>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => {
        const addr = instance.server.address();
        if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
        cleanups.push(() => instance.close());
        resolve({ baseUrl: `http://127.0.0.1:${addr.port}` });
      });
    });
  }

  function createD1Harness(envOverrides: Record<string, string> = {}) {
    const db: MockD1Database = createMockD1Database();
    cleanups.push(() => db.close());
    const call = (urlPath: string, init: RequestInit = {}) =>
      onRequest({
        request: new Request(`https://dhanora.app${urlPath}`, init),
        env: {
          DB: db,
          ENVIRONMENT: 'production',
          APP_BASE_URL: 'https://dhanora.app',
          DISABLE_RATE_LIMIT: 'true',
          ALLOW_TEST_BILLING: 'false',
          ALLOW_LIVE_CHARGES: 'false',
          OPERATOR_API_KEY: 'op_metrics_key_777',
          ...envOverrides,
        },
      });
    return { db, call };
  }

  it('propagates X-Request-Id, serves /api/health/ready v5, redacts PII in /api/telemetry/errors, forwards Sentry envelopes, and exposes /api/operator/metrics on both SQLite and D1', async () => {
    const sentryCaptures: Array<{ url: string; auth: string | null; body: string }> = [];
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/envelope/')) {
        const headers = new Headers(init?.headers);
        sentryCaptures.push({
          url,
          auth: headers.get('x-sentry-auth'),
          body: String(init?.body ?? ''),
        });
        return new Response('{}', { status: 200 });
      }
      return fetch(input, init);
    }) as typeof fetch;

    const { baseUrl } = await startNodeServer(
      { SENTRY_DSN: 'https://pubKey123@o999.ingest.sentry.io/450123' },
      mockFetch
    );

    // 1. Readiness probe preserves valid custom X-Request-Id
    const readyRes = await fetch(`${baseUrl}/api/health/ready`, {
      headers: { 'X-Request-Id': 'req_custom_probe_001' },
    });
    expect(readyRes.status).toBe(200);
    expect(readyRes.headers.get('x-request-id')).toBe('req_custom_probe_001');
    const readyJson = await readyRes.json();
    expect(readyJson).toMatchObject({
      ok: true,
      ready: true,
      engine: 'sqlite',
      environment: 'staging',
      schemaVersion: 5,
      requestId: 'req_custom_probe_001',
    });

    // 2. Client crash telemetry strips PAN, IFSC, bank numbers, emails & tokens and forwards to Sentry
    const crashRes = await fetch(`${baseUrl}/api/telemetry/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'error-boundary',
        message:
          'Crash rendering user rajesh@patel.in PAN ABCDE1234F IFSC SBIN0001234 acct 987654321012 Bearer eyJhbGciOiJIUzI1NiJ9.secret',
        stack: 'Error at TransactionsView.tsx:120 (hl_session=raw_secret_token_99)',
        pagePath: '/app/transactions',
        appVersion: '1.0.0',
      }),
    });
    expect(crashRes.status).toBe(202);
    expect(sentryCaptures.length).toBe(1);
    expect(sentryCaptures[0].url).toBe('https://o999.ingest.sentry.io/api/450123/envelope/');
    expect(sentryCaptures[0].auth).toContain('sentry_key=pubKey123');
    expect(sentryCaptures[0].body).not.toContain('ABCDE1234F');
    expect(sentryCaptures[0].body).not.toContain('SBIN0001234');
    expect(sentryCaptures[0].body).not.toContain('987654321012');
    expect(sentryCaptures[0].body).not.toContain('rajesh@patel.in');
    expect(sentryCaptures[0].body).not.toContain('raw_secret_token_99');

    // 3. Operator metrics requires X-Operator-Key and reports SLO latency + redacted recentErrors
    const unauthMetrics = await fetch(`${baseUrl}/api/operator/metrics`);
    expect(unauthMetrics.status).toBe(401);

    const authMetrics = await fetch(`${baseUrl}/api/operator/metrics`, {
      headers: { 'X-Operator-Key': 'op_metrics_key_777' },
    });
    expect(authMetrics.status).toBe(200);
    const metricsJson = (await authMetrics.json()) as {
      ok: boolean;
      metrics: {
        totalRequests: number;
        clientCrashReports: number;
        latency: { samples: number; p95Ms: number };
        recentErrors: Array<{ message: string; stack: string }>;
      };
    };
    expect(metricsJson.ok).toBe(true);
    expect(metricsJson.metrics.totalRequests).toBeGreaterThanOrEqual(3);
    expect(metricsJson.metrics.clientCrashReports).toBe(1);
    expect(metricsJson.metrics.recentErrors[0].message).not.toContain('ABCDE1234F');
    expect(metricsJson.metrics.recentErrors[0].stack).not.toContain('raw_secret_token_99');

    // 4. Verify identical parity on Cloudflare D1 Edge handler
    const { call } = createD1Harness();
    const d1Ready = await call('/api/health/ready', {
      headers: { 'X-Request-Id': 'req_edge_d1_probe_99' },
    });
    expect(d1Ready.status).toBe(200);
    expect(d1Ready.headers.get('x-request-id')).toBe('req_edge_d1_probe_99');
    expect(await d1Ready.json()).toMatchObject({
      ok: true,
      ready: true,
      engine: 'd1',
      environment: 'production',
      schemaVersion: 5,
    });

    const d1Crash = await call('/api/telemetry/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Edge client error for meera@shah.in PAN ZZZZZ9999A',
        pagePath: '/app/overview',
      }),
    });
    expect(d1Crash.status).toBe(202);

    const d1Metrics = await call('/api/operator/metrics', {
      headers: { 'X-Operator-Key': 'op_metrics_key_777' },
    });
    expect(d1Metrics.status).toBe(200);
    const d1MetricsBody = await d1Metrics.json();
    expect(d1MetricsBody.metrics.clientCrashReports).toBe(1);
    expect(d1MetricsBody.metrics.recentErrors[0].message).not.toContain('ZZZZZ9999A');
  });

  it('formats structured JSON logs, parses Sentry DSNs, and executes cold SQLite backup & zero-paise-drift restore verification', () => {
    const parsed = parseSentryDsn('https://abc123key@o42.ingest.us.sentry.io/98765');
    expect(parsed).toMatchObject({
      publicKey: 'abc123key',
      projectId: '98765',
      envelopeUrl: 'https://o42.ingest.us.sentry.io/api/98765/envelope/',
    });
    expect(parseSentryDsn('not-a-valid-url')).toBeNull();

    const logEntry = buildStructuredLogEntry({
      level: 'warn',
      engine: 'd1',
      environment: 'production',
      requestId: 'req_log_test_1234',
      method: 'POST',
      path: '/api/sync/delta',
      status: 403,
      durationMs: 4.567,
      message: 'Blocked user@example.com Bearer secret_jwt_123',
    });
    expect(logEntry.durationMs).toBe(4.57);
    expect(logEntry.message).toContain('[REDACTED_HANDLE]');
    expect(logEntry.message).not.toContain('user@example.com');
    expect(logEntry.message).toContain('Bearer [REDACTED_TOKEN]');
    expect(redactTelemetryText('hl_session=abc123xyz')).toBe('hl_session=[REDACTED_COOKIE]');

    // Run full multi-household backup + cold restore + integer-paise parity verification
    const manifest = runBackupAndRestoreVerification({ selfTest: true });
    expect(manifest).toMatchObject({
      ok: true,
      schemaVersion: 5,
      householdsVerified: 2,
      transactionsVerified: 235,
      sqliteIntegrityCheck: 'ok',
      paiseDrift: 0,
      paiseParityExact: true,
    });
    expect(manifest.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
});
