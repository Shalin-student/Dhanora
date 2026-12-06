// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import { createSyncDatabase } from '../../server/db.mjs';
import { createD1Store, ensureD1Schema } from '../../server/edge/d1Store.mjs';
import {
  computeStateDelta,
  mergeDeltaIntoState,
  type PackedChangesResponse,
} from '../../server/edge/ledgerSyncCore.mjs';
import { createSeedState } from '../data/seed';
import {
  createLegacyPreNormalizedSqliteFile,
  createMockD1Database,
  onRequest,
  type MockD1Database,
} from './sqliteD1TestHelper.mjs';

function extractCookie(res: Response): string {
  return (res.headers.get('set-cookie') || '').split(';')[0];
}

describe('Phase 1 — Normalized Relational Tables, Incremental Delta Sync & SQL Search/Pagination', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  function startSqliteServer() {
    const instance: SyncServerInstance = createSyncServer({
      dbPath: ':memory:',
      requireAuthForSync: true,
      disableRateLimit: true,
      env: {
        NODE_ENV: 'test',
        ALLOW_TEST_BILLING: 'true',
        ALLOW_LIVE_CHARGES: 'false',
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

  function startD1Edge() {
    const db: MockD1Database = createMockD1Database();
    cleanups.push(() => db.close());
    const call = (urlPath: string, init: RequestInit = {}) =>
      onRequest({
        request: new Request(`https://dhanora.app${urlPath}`, init),
        env: {
          DB: db,
          APP_BASE_URL: 'https://dhanora.app',
          DISABLE_RATE_LIMIT: 'true',
          ALLOW_TEST_BILLING: 'true',
          ALLOW_LIVE_CHARGES: 'false',
        },
      });
    return { db, call };
  }

  it('backfills legacy household_state blobs seamlessly into normalized tables on both SQLite and D1', async () => {
    const seed = createSeedState();
    const stamp = '2026-12-06T08:00:00.000Z';
    const legacyFile = createLegacyPreNormalizedSqliteFile({
      householdId: 'hh-legacy-1',
      householdName: 'Patel Parivar',
      state: seed,
      revision: 7,
    });
    cleanups.push(() => legacyFile.cleanup());
    const sqlitePath = legacyFile.dbPath;

    // Opening via createSyncDatabase must run Migration 5 and backfill normalized tables automatically
    const store = createSyncDatabase(sqlitePath);
    cleanups.push(() => store.close());

    const snap = store.getSnapshot('hh-legacy-1');
    expect(snap.revision).toBe(7);
    expect(snap.state?.transactions.length).toBe(seed.transactions.length);
    expect(snap.state?.accounts.length).toBe(seed.accounts.length);
    expect(snap.state?.categories.length).toBe(seed.categories.length);
    expect(snap.state?.goals.length).toBe(seed.goals.length);

    // Search normalized SQL table directly via searchTransactions
    const search = store.searchTransactions('hh-legacy-1', { q: 'payroll', limit: 10 });
    expect(search.totalCount).toBeGreaterThan(0);
    expect(search.summary.incomeMinor).toBeGreaterThan(0);

    // Also verify D1 lazy backfill when legacy row exists in household_state
    const d1 = createMockD1Database();
    cleanups.push(() => d1.close());
    await ensureD1Schema(d1);
    const rawDriver = d1 as unknown as {
      prepare: (sql: string) => { bind: (...args: unknown[]) => { run: () => Promise<unknown> } };
    };
    await rawDriver
      .prepare('INSERT INTO households (id, name, plan_tier, plan_status, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('hh-d1-leg', 'Shah Family', 'free', 'active', stamp)
      .run();
    await rawDriver
      .prepare(
        'INSERT INTO household_state (id, revision, state_json, updated_at, updated_by_member_id, updated_by_name) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind('hh-d1-leg', 4, JSON.stringify(seed), stamp, 'm-alex', 'Alex')
      .run();

    const d1Store = createD1Store(d1);
    const d1Snap = await d1Store.getSnapshot('hh-d1-leg');
    expect(d1Snap.revision).toBe(4);
    expect(d1Snap.state?.transactions.length).toBe(seed.transactions.length);
    const d1Search = await d1Store.searchTransactions('hh-d1-leg', { type: 'expense', limit: 5 });
    expect(d1Search.items.length).toBe(5);
    expect(d1Search.hasMore).toBe(true);
  });

  it('syncs non-overlapping concurrent edits without conflict and resolves same-entry conflicts deterministically on both SQLite and D1', async () => {
    const { baseUrl } = await startSqliteServer();
    const { call } = startD1Edge();

    const runEngineScenario = async (
      name: string,
      reqJson: (
        urlPath: string,
        method: string,
        cookie: string,
        body?: unknown
      ) => Promise<{ status: number; json: Record<string, unknown>; cookie: string }>
    ) => {
      // 1. Admin signs up & seeds initial household state
      const signup = await reqJson('/api/auth/signup', 'POST', '', {
        name: 'Rajesh',
        email: `rajesh-${name}@dhanora.in`,
        password: 'Password123!',
        role: 'admin',
        memberId: 'm-alex',
        householdName: 'Patel Household',
      });
      expect(signup.status).toBe(200);
      const adminCookie = signup.cookie;

      const seed = createSeedState();
      const putSeed = await reqJson('/api/state', 'PUT', adminCookie, {
        baseRevision: 0,
        state: seed,
      });
      expect(putSeed.status).toBe(200);
      const baseRev = Number(putSeed.json.revision);
      expect(baseRev).toBe(1);

      // 2. Partner joins via invite
      const invRes = await reqJson('/api/invites', 'POST', adminCookie, {
        role: 'partner',
      });
      const code = (invRes.json.invite as { code: string }).code;
      const partnerSignup = await reqJson('/api/auth/signup', 'POST', '', {
        name: 'Maya',
        email: `maya-${name}@dhanora.in`,
        password: 'Password123!',
        role: 'partner',
        memberId: 'm-maya',
        inviteCode: code,
      });
      const partnerCookie = partnerSignup.cookie;

      // 3. Admin adds tx-delta-admin (tiny <1KB payload), Partner concurrently adds tx-delta-partner at SAME baseRevision=1!
      const adminNewTx = {
        ...seed.transactions[0],
        id: 'tx-delta-admin',
        type: 'expense' as const,
        merchant: 'Ahmedabad Organic Mart',
        amount: 845.5,
        baseAmount: 845.5,
        date: '2026-12-05',
        memberId: 'm-alex',
      };
      const deltaAdmin = computeStateDelta(seed, {
        ...seed,
        transactions: [adminNewTx, ...seed.transactions],
      });
      expect(JSON.stringify(deltaAdmin).length).toBeLessThan(1200);

      const resA = await reqJson('/api/sync/delta', 'POST', adminCookie, {
        baseRevision: baseRev,
        delta: deltaAdmin,
      });
      expect(resA.status).toBe(200);
      expect(resA.json.revision).toBe(2);
      expect((resA.json.conflicts as unknown[]).length).toBe(0);

      const partnerNewTx = {
        ...seed.transactions[0],
        id: 'tx-delta-partner',
        type: 'expense' as const,
        merchant: 'Surat Silk Emporium',
        amount: 1250.25,
        baseAmount: 1250.25,
        date: '2026-12-06',
        memberId: 'm-maya',
      };
      const deltaPartner = computeStateDelta(seed, {
        ...seed,
        transactions: [partnerNewTx, ...seed.transactions],
      });
      const resB = await reqJson('/api/sync/delta', 'POST', partnerCookie, {
        baseRevision: baseRev, // stale baseRevision=1, but different entry ID!
        delta: deltaPartner,
      });
      expect(resB.status).toBe(200);
      expect(resB.json.revision).toBe(3);
      expect((resB.json.conflicts as unknown[]).length).toBe(0);

      // Partner receives Admin's concurrent tx-delta-admin in serverChanges!
      const srvChanges = resB.json.serverChanges as PackedChangesResponse;
      expect((srvChanges.upserts.transactions || []).some((t) => t.id === 'tx-delta-admin')).toBe(true);

      // Merge on Partner's client produces both transactions cleanly
      const mergedClient = mergeDeltaIntoState(
        { ...seed, transactions: [partnerNewTx, ...seed.transactions] },
        srvChanges
      );
      expect(mergedClient.transactions.some((t) => t.id === 'tx-delta-admin')).toBe(true);
      expect(mergedClient.transactions.some((t) => t.id === 'tx-delta-partner')).toBe(true);

      // 4. Same-entry conflict: Partner tries to overwrite tx-delta-admin at stale baseRevision=1 with strategy='server-wins'
      const conflictingEdit = {
        ...adminNewTx,
        amount: 999,
        baseAmount: 999,
        note: 'Stale overwrite attempt',
      };
      const conflictRes = await reqJson('/api/sync/delta', 'POST', partnerCookie, {
        baseRevision: 1,
        strategy: 'server-wins',
        delta: { upserts: { transactions: [conflictingEdit] }, deletes: {} },
      });
      expect(conflictRes.status).toBe(200);
      const conflicts = conflictRes.json.conflicts as Array<{ id: string; resolution: string }>;
      expect(conflicts.length).toBe(1);
      expect(conflicts[0]).toMatchObject({ id: 'tx-delta-admin', resolution: 'server_kept' });

      // 5. GET /api/sync/changes?sinceRevision=1 returns both new transactions
      const changesFeed = await reqJson('/api/sync/changes?sinceRevision=1', 'GET', adminCookie);
      expect(changesFeed.status).toBe(200);
      const feedTxs = (changesFeed.json.upserts as { transactions: Array<{ id: string }> }).transactions;
      expect(feedTxs.map((t) => t.id)).toEqual(
        expect.arrayContaining(['tx-delta-admin', 'tx-delta-partner'])
      );

      // 6. Server-side search & pagination (`GET /api/transactions`)
      const searchSilk = await reqJson(
        '/api/transactions?q=silk&limit=10&offset=0',
        'GET',
        adminCookie
      );
      expect(searchSilk.status).toBe(200);
      expect(searchSilk.json.totalCount).toBe(1);
      expect((searchSilk.json.items as Array<{ id: string }>)[0].id).toBe('tx-delta-partner');
      expect((searchSilk.json.summary as { expenseMinor: number }).expenseMinor).toBe(125025);
    };

    await runEngineScenario('sqlite', async (urlPath, method, cookie, body) => {
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return {
        status: res.status,
        json: (await res.json()) as Record<string, unknown>,
        cookie: extractCookie(res) || cookie,
      };
    });

    await runEngineScenario('d1', async (urlPath, method, cookie, body) => {
      const res = await call(urlPath, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return {
        status: res.status,
        json: (await res.json()) as Record<string, unknown>,
        cookie: extractCookie(res) || cookie,
      };
    });
  });

  it('enforces strict Dependent & Advisor RBAC boundaries on delta sync, changes feed, and SQL transaction search', async () => {
    const { call } = startD1Edge();

    const adminSignup = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alex',
        email: 'alex-rbac@dhanora.in',
        password: 'Password123!',
        role: 'admin',
        memberId: 'm-alex',
      }),
    });
    const adminCookie = extractCookie(adminSignup);

    const seed = createSeedState();
    seed.emergencyInfo = {
      willLocation: 'Safe Locker #9',
      bankLockerInfo: 'SBI Vault 42',
      advisorContact: 'CA Mehta',
      nomineeNotes: 'Private family instructions',
    };
    await call('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ baseRevision: 0, state: seed }),
    });

    // Invite dependent (m-leo) and advisor
    const depInv = await (
      await call('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'dependent' }),
      })
    ).json();
    const depSignup = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Leo',
        email: 'leo-rbac@dhanora.in',
        password: 'Password123!',
        role: 'dependent',
        memberId: 'm-leo',
        inviteCode: depInv.invite.code,
      }),
    });
    const depCookie = extractCookie(depSignup);

    const advInv = await (
      await call('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'advisor' }),
      })
    ).json();
    const advSignup = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CA Mehta',
        email: 'advisor-rbac@dhanora.in',
        password: 'Password123!',
        role: 'advisor',
        memberId: 'm-adv',
        inviteCode: advInv.invite.code,
      }),
    });
    const advCookie = extractCookie(advSignup);

    // Advisor cannot write via /api/sync/delta
    const advDelta = await call('/api/sync/delta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: advCookie },
      body: JSON.stringify({ baseRevision: 1, delta: { upserts: {}, deletes: {} } }),
    });
    expect(advDelta.status).toBe(403);
    expect((await advDelta.json()).error).toBe('ADVISOR_READ_ONLY');

    // Advisor changes feed strips emergencyInfo
    const advChanges = await (
      await call('/api/sync/changes?sinceRevision=0', {
        headers: { Cookie: advCookie },
      })
    ).json();
    expect(advChanges.emergencyInfo).toBeUndefined();

    // Dependent cannot search parent's transactions even when passing memberId=m-alex!
    const depSearch = await (
      await call('/api/transactions?memberId=m-alex&limit=100', {
        headers: { Cookie: depCookie },
      })
    ).json();
    expect(depSearch.items.every((tx: { memberId: string }) => tx.memberId === 'm-leo')).toBe(true);

    // Dependent cannot delete a parent's transaction or mutate budgets via delta sync
    const depForbiddenDel = await call('/api/sync/delta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: depCookie },
      body: JSON.stringify({
        baseRevision: 1,
        delta: { upserts: {}, deletes: { transactions: ['tx-110'] } }, // owned by m-alex
      }),
    });
    expect(depForbiddenDel.status).toBe(403);

    // Dependent CAN add their own transaction via delta sync
    const depOwnDelta = await call('/api/sync/delta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: depCookie },
      body: JSON.stringify({
        baseRevision: 1,
        delta: {
          upserts: {
            transactions: [
              {
                id: 'tx-leo-snack',
                type: 'expense',
                amount: 12.5,
                baseAmount: 12.5,
                currency: 'USD',
                date: '2026-12-06',
                merchant: 'Campus Bookstore',
                categoryId: 'cat-kids',
                accountId: 'acc-cash',
                memberId: 'm-leo',
                tags: [],
                note: 'Notebook',
                status: 'cleared',
                createdAt: '2026-12-06T10:00:00Z',
              },
            ],
          },
          deletes: {},
        },
      }),
    });
    expect(depOwnDelta.status).toBe(200);
  });
});
