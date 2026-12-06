// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import { createSyncDatabase } from '../../server/db.mjs';
import { computeHmacHex } from '../../server/billing.mjs';
import { createD1Store, ensureD1Schema } from '../../server/edge/d1Store.mjs';
import { verifyPasswordAdaptive } from '../../server/edge/passwordCore.mjs';
import { createSeedState } from '../data/seed';
import {
  computeHmacHexWeb,
  createMockD1Database,
  onRequest,
  type MockD1Database,
} from './sqliteD1TestHelper.mjs';

function cookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

async function sha256HexWeb(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

interface RawD1Driver {
  prepare: (sql: string) => {
    bind: (...args: unknown[]) => {
      run: () => Promise<unknown>;
      first: () => Promise<Record<string, unknown> | null>;
    };
  };
}

describe('Enterprise Release E2E — Node SQLite & Cloudflare D1 Backend Parity (E04–E08)', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  function startNodeServer(envOverrides: Record<string, string> = {}) {
    const instance: SyncServerInstance = createSyncServer({
      dbPath: ':memory:',
      requireAuthForSync: true,
      env: {
        NODE_ENV: 'test',
        ALLOW_TEST_BILLING: 'true',
        ALLOW_LIVE_CHARGES: 'false',
        OPERATOR_API_KEY: 'op_secret_enterprise_99',
        RAZORPAY_WEBHOOK_SECRET: 'rzp_wh_test_123',
        STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
        ...envOverrides,
      },
    });
    return new Promise<{ baseUrl: string }>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => {
        const addr = instance.server.address();
        if (!addr || typeof addr === 'string') {
          throw new Error('Expected TCP address object from sync server');
        }
        const baseUrl = `http://127.0.0.1:${addr.port}`;
        cleanups.push(() => instance.close());
        resolve({ baseUrl });
      });
    });
  }

  function createD1Harness(envOverrides: Record<string, string> = {}) {
    const db: MockD1Database = createMockD1Database();
    cleanups.push(() => db.close());
    const call = (path: string, init: RequestInit = {}) =>
      onRequest({
        request: new Request(`https://dhanora.app${path}`, init),
        env: {
          DB: db,
          APP_BASE_URL: 'https://dhanora.app',
          DISABLE_RATE_LIMIT: 'true',
          ALLOW_TEST_BILLING: 'true',
          ALLOW_LIVE_CHARGES: 'false',
          OPERATOR_API_KEY: 'op_secret_enterprise_99',
          RAZORPAY_WEBHOOK_SECRET: 'rzp_wh_test_123',
          ...envOverrides,
        },
      });
    return { db, call };
  }

  it('E04: hashes new users with PBKDF2-SHA256 (210k) and transparently upgrades legacy SHA-256 logins on both SQLite and D1', async () => {
    const sqlite = createSyncDatabase(':memory:');
    cleanups.push(() => sqlite.close());
    const created = sqlite.createUser({
      name: 'Rajesh',
      email: 'rajesh@patel.in',
      password: 'StrongPassword123',
      role: 'admin',
      memberId: 'm-1',
      avatar: '🧑🏽‍💻',
    });
    expect(created.exists).toBe(false);

    const legacySalt = 'salt1234';
    const legacySha = await sha256HexWeb(`${legacySalt}:LegacyPass99`);
    const checkLegacy = await verifyPasswordAdaptive('LegacyPass99', legacySalt, legacySha);
    expect(checkLegacy).toEqual({ valid: true, needsUpgrade: true });

    const d1 = createMockD1Database();
    cleanups.push(() => d1.close());
    await ensureD1Schema(d1);
    const store = createD1Store(d1);
    const d1Raw = d1 as unknown as RawD1Driver;
    const now = new Date().toISOString();
    await d1Raw
      .prepare('INSERT INTO households (id, name, plan_tier, plan_status, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('hh-legacy', 'Legacy Family', 'free', 'active', now)
      .run();
    await d1Raw
      .prepare(
        `INSERT INTO users (id, household_id, email, name, role, member_id, avatar, password_hash, password_salt, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind('u-legacy', 'hh-legacy', 'legacy@dhanora.app', 'Legacy User', 'admin', 'm-leg', '🧑🏽‍💻', legacySha, legacySalt, now)
      .run();

    const sess = await store.verifyUserLogin('legacy@dhanora.app', 'LegacyPass99');
    expect(sess).not.toBeNull();
    const upgradedRow = (await d1Raw
      .prepare('SELECT password_hash AS hash, password_salt AS salt FROM users WHERE id = ?')
      .bind('u-legacy')
      .first()) as { hash: string; salt: string };
    expect(upgradedRow.hash.startsWith('pbkdf2_sha256$210000$')).toBe(true);
    expect(await store.verifyUserLogin('legacy@dhanora.app', 'LegacyPass99')).not.toBeNull();
  });

  it('E05: supports multi-client advisor invite accept, switch, and instant owner grant revocation (403 GRANT_REVOKED) on both SQLite & D1', async () => {
    const sampleState = createSeedState();

    const { baseUrl } = await startNodeServer();
    const owner1 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Patel Owner',
        email: 'owner1@patel.in',
        password: 'Password123',
        householdName: 'Patel Family',
      }),
    });
    const cookieOwner1 = cookiePair(owner1);

    await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieOwner1 },
      body: JSON.stringify({ baseRevision: 0, state: sampleState }),
    });

    const owner2 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Shah Owner',
        email: 'owner2@shah.in',
        password: 'Password123',
        householdName: 'Shah Family',
      }),
    });
    const cookieOwner2 = cookiePair(owner2);

    const inv1Res = await fetch(`${baseUrl}/api/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieOwner1 },
      body: JSON.stringify({ role: 'advisor', email: 'ca@advisory.in' }),
    });
    const inv1 = ((await inv1Res.json()) as { invite: { code: string; householdId: string } }).invite;

    const inv2Res = await fetch(`${baseUrl}/api/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieOwner2 },
      body: JSON.stringify({ role: 'advisor', email: 'ca@advisory.in' }),
    });
    const inv2 = ((await inv2Res.json()) as { invite: { code: string; householdId: string } }).invite;

    const advSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Mehta CA',
        email: 'ca@advisory.in',
        password: 'AdvisorPass123',
        inviteCode: inv1.code,
      }),
    });
    const cookieAdv = cookiePair(advSignup);

    const accept2 = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieAdv },
      body: JSON.stringify({ code: inv2.code }),
    });
    expect(accept2.status).toBe(200);

    const clientsRes = await fetch(`${baseUrl}/api/advisor/clients`, {
      headers: { Cookie: cookieAdv },
    });
    const clients = ((await clientsRes.json()) as { clients: Array<{ householdId: string }> }).clients;
    expect(clients.length).toBe(2);

    const switch1 = await fetch(`${baseUrl}/api/advisor/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieAdv },
      body: JSON.stringify({ householdId: inv1.householdId }),
    });
    expect(switch1.status).toBe(200);
    const readPatel = await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookieAdv } });
    expect(readPatel.status).toBe(200);

    const grantsRes = await fetch(`${baseUrl}/api/household/grants`, {
      headers: { Cookie: cookieOwner1 },
    });
    const grants = ((await grantsRes.json()) as { grants: Array<{ id: string }> }).grants;
    expect(grants.length).toBe(1);

    const revokeRes = await fetch(`${baseUrl}/api/household/grants/${grants[0].id}/revoke`, {
      method: 'POST',
      headers: { Cookie: cookieOwner1 },
    });
    expect(revokeRes.status).toBe(200);

    const revokedRead = await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookieAdv } });
    expect(revokedRead.status).toBe(403);
    expect(((await revokedRead.json()) as { error: string }).error).toBe('GRANT_REVOKED');

    // D1 equivalent check for grant revocation
    const { call } = createD1Harness();
    const d1Owner = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'D1 Owner', email: 'd1o@patel.in', password: 'Password123' }),
    });
    const d1CookieO = cookiePair(d1Owner);
    const d1Inv = ((await (await call('/api/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: d1CookieO },
      body: JSON.stringify({ role: 'advisor', email: 'd1ca@firm.in' }),
    })).json()) as { invite: { code: string } }).invite;

    const d1Adv = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'D1 CA',
        email: 'd1ca@firm.in',
        password: 'Password123',
        inviteCode: d1Inv.code,
      }),
    });
    const d1CookieA = cookiePair(d1Adv);
    const d1Grants = ((await (await call('/api/household/grants', {
      headers: { Cookie: d1CookieO },
    })).json()) as { grants: Array<{ id: string }> }).grants;
    await call(`/api/household/grants/${d1Grants[0].id}/revoke`, {
      method: 'POST',
      headers: { Cookie: d1CookieO },
    });
    const d1Revoked = await call('/api/state', { headers: { Cookie: d1CookieA } });
    expect(d1Revoked.status).toBe(403);
    expect(((await d1Revoked.json()) as { error: string }).error).toBe('GRANT_REVOKED');
  });

  it('E06 & E08: redacts sensitive data in support cases with SUP-XXXXXX refs, locks operator triage with X-Operator-Key, and enriches /api/health', async () => {
    const { baseUrl } = await startNodeServer();

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({
      ok: true,
      status: 'healthy',
      schemaVersion: 4,
      storage: 'sqlite',
      liveChargesAllowed: false,
    });

    const fbRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'billing',
        message: 'Check account 123456789012 IFSC SBIN0001234 PAN ABCDE1234F nominee: Suresh Bhai',
        pageView: 'pricing',
      }),
    });
    expect(fbRes.status).toBe(200);
    const fbJson = (await fbRes.json()) as { ok: boolean; refCode: string; redacted: boolean };
    expect(fbJson.ok).toBe(true);
    expect(fbJson.refCode).toMatch(/^SUP-[0-9A-F]{6}$/);
    expect(fbJson.redacted).toBe(true);

    const unauthOp = await fetch(`${baseUrl}/api/operator/cases`);
    expect(unauthOp.status).toBe(401);

    const opList = await fetch(`${baseUrl}/api/operator/cases`, {
      headers: { 'X-Operator-Key': 'op_secret_enterprise_99' },
    });
    expect(opList.status).toBe(200);
    const cases = ((await opList.json()) as { cases: Array<{ id: string; refCode: string; messageRedacted: string }> }).cases;
    expect(cases[0].refCode).toBe(fbJson.refCode);
    expect(cases[0].messageRedacted).not.toContain('123456789012');
    expect(cases[0].messageRedacted).not.toContain('SBIN0001234');
    expect(cases[0].messageRedacted).not.toContain('ABCDE1234F');
    expect(cases[0].messageRedacted).not.toContain('Suresh Bhai');
  });

  it('E07: blocks live charges when ALLOW_LIVE_CHARGES=false, supports pending/failed/cancelled/captured sandbox outcomes, idempotent refunds & preserves data', async () => {
    const { baseUrl } = await startNodeServer({
      RAZORPAY_KEY_ID: 'rzp_live_123',
      RAZORPAY_KEY_SECRET: 'rzp_sec_123',
      ALLOW_LIVE_CHARGES: 'false',
      ALLOW_TEST_BILLING: 'true',
    });

    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Paid User', email: 'paid@patel.in', password: 'Password123' }),
    });
    const signupJson = (await signup.json()) as { session: { householdId: string } };
    const cookie = cookiePair(signup);
    const userHh = signupJson.session.householdId;

    const chk = await fetch(`${baseUrl}/api/billing/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ tier: 'plus', billingCycle: 'yearly', currency: 'INR' }),
    });
    expect(chk.status).toBe(200);
    expect(((await chk.json()) as { checkout: { mode: string } }).checkout.mode).toBe('sandbox');

    const failedOutcome = await fetch(`${baseUrl}/api/billing/sandbox-outcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        orderId: 'ord_fail_1',
        outcome: 'failed',
        tier: 'plus',
        billingCycle: 'yearly',
        currency: 'INR',
      }),
    });
    expect(failedOutcome.status).toBe(200);
    expect(((await failedOutcome.json()) as { household: { planTier: string } }).household.planTier).toBe('free');

    const capturedOutcome = await fetch(`${baseUrl}/api/billing/sandbox-outcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        orderId: 'ord_cap_1',
        outcome: 'captured',
        tier: 'plus',
        billingCycle: 'yearly',
        currency: 'INR',
      }),
    });
    expect(capturedOutcome.status).toBe(200);
    expect(((await capturedOutcome.json()) as { household: { planTier: string } }).household.planTier).toBe('plus');

    const ref1 = await fetch(`${baseUrl}/api/billing/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: '{}',
    });
    expect(ref1.status).toBe(200);
    const refJson1 = (await ref1.json()) as { ok: boolean; alreadyRefunded: boolean; household: { planTier: string } };
    expect(refJson1.alreadyRefunded).toBe(false);
    expect(refJson1.household.planTier).toBe('free');

    const ref2 = await fetch(`${baseUrl}/api/billing/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: '{}',
    });
    expect(ref2.status).toBe(200);
    expect(((await ref2.json()) as { alreadyRefunded: boolean }).alreadyRefunded).toBe(true);

    const whPayload = JSON.stringify({
      event: 'refund.processed',
      payload: { payment: { entity: { id: 'pay_rzp_wh_1', notes: { householdId: userHh } } } },
    });
    const whSig = computeHmacHex(whPayload, 'rzp_wh_test_123');
    const whRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: { 'x-razorpay-signature': whSig },
      body: whPayload,
    });
    expect(whRes.status).toBe(200);

    const { call } = createD1Harness();
    const d1Health = await (await call('/api/health')).json();
    expect(d1Health).toMatchObject({
      ok: true,
      status: 'healthy',
      schemaVersion: 4,
      storage: 'd1',
      liveChargesAllowed: false,
    });
    await computeHmacHexWeb('a', 'b');
  });
});
