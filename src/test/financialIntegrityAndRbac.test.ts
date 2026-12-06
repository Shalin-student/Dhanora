// @vitest-environment node
// @ts-expect-error Node built-in without @types/node in tsconfig
import fs from 'node:fs';
// @ts-expect-error Node built-in without @types/node in tsconfig
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import { createSyncDatabase } from '../../server/db.mjs';
import { createD1Store, ensureD1Schema } from '../../server/edge/d1Store.mjs';
// @ts-expect-error Untyped ESM edge module
import { PLAN_CATALOG } from '../../server/edge/billingCore.mjs';
import { createIndianSampleState } from '../data/indianSampleSeed';
import { createSeedState } from '../data/seed';
import {
  compute503020Breakdown,
  computeCategorySpending,
  computeMonthlySummary,
  computeNetWorth,
} from '../utils/calculations';
import { exportTransactionsToCsv } from '../utils/csv';
import { canCreateGoal, getEffectivePlanTier, isTrialExpired } from '../utils/entitlements';
import { computeCategoryEnvelopesWithRollover } from '../utils/forecast';
import { getRoleCapabilities } from '../utils/permissions';
import { compareIndianTaxRegimes } from '../utils/planners';
import { createMockD1Database, onRequest, type MockD1Database } from './sqliteD1TestHelper.mjs';

function callEdgeApi(
  db: MockD1Database,
  urlPath: string,
  init: RequestInit = {},
  envOverrides: Record<string, unknown> = {}
) {
  const req = new Request(`https://hearthledger-7ar.pages.dev${urlPath}`, init);
  return onRequest({
    request: req,
    env: {
      DB: db,
      APP_BASE_URL: 'https://hearthledger-7ar.pages.dev',
      DISABLE_RATE_LIMIT: 'true',
      ...envOverrides,
    },
  });
}

function cookieFrom(res: Response): string {
  return (res.headers.get('set-cookie') || '').split(';')[0];
}

describe('Phase C: Financial Integrity, Strict Server RBAC, Migrations & Entitlements', () => {
  const dbs: MockD1Database[] = [];
  const servers: SyncServerInstance[] = [];

  afterEach(async () => {
    while (dbs.length > 0) dbs.pop()?.close();
    while (servers.length > 0) {
      const s = servers.pop();
      if (s) await s.close();
    }
  });

  function freshD1() {
    const db = createMockD1Database();
    dbs.push(db);
    return db;
  }

  it('maintains exact paise/rupee parity across summary, category totals, 50/30/20, envelopes, net worth, and CSV export', () => {
    const state = createIndianSampleState('en');
    const month = '2026-12';

    // Add a mixed-currency USD expense, a split transaction, and an internal account transfer
    const augmented = {
      ...state,
      accounts: [
        ...state.accounts,
        {
          id: 'in-acc-cc',
          name: 'HDFC Millennia Card',
          type: 'credit' as const,
          ownerId: 'in-m-aarav',
          initialBalance: -12450.5,
          institution: 'HDFC Bank',
          color: '#b42318',
          currency: 'INR' as const,
        },
      ],
      transactions: [
        ...state.transactions,
        {
          id: 'tx-usd-cloud',
          type: 'expense' as const,
          amount: 12.5,
          currency: 'USD' as const,
          baseAmount: 1050.75,
          date: '2026-12-18',
          merchant: 'Cloud Family Storage',
          categoryId: 'in-cat-utilities',
          accountId: 'in-acc-cc',
          memberId: 'in-m-aarav',
          tags: ['subscription'],
          note: 'USD card bill',
          status: 'cleared' as const,
          splits: [
            { memberId: 'in-m-aarav', amount: 525.38, settled: true },
            { memberId: 'in-m-meera', amount: 525.37, settled: false },
          ],
          createdAt: '2026-12-18T10:00:00Z',
        },
        {
          id: 'tx-internal-transfer',
          type: 'transfer' as const,
          amount: 25000,
          currency: 'INR' as const,
          baseAmount: 25000,
          date: '2026-12-19',
          merchant: 'Move to Emergency FD',
          categoryId: 'in-cat-utilities',
          accountId: 'in-acc-hdfc',
          toAccountId: 'in-acc-sbi',
          memberId: 'in-m-shared',
          tags: ['transfer'],
          note: 'Internal transfer should not inflate spend or income',
          status: 'cleared' as const,
          createdAt: '2026-12-19T10:00:00Z',
        },
      ],
    };

    const summary = computeMonthlySummary(augmented.transactions, month, 'all');
    const expCats = computeCategorySpending(
      augmented.transactions,
      augmented.categories,
      month,
      'expense',
      'all'
    );
    const envelopes = computeCategoryEnvelopesWithRollover(
      augmented.transactions,
      augmented.categories,
      month,
      'all'
    );
    const rule = compute503020Breakdown(augmented.transactions, augmented.categories, month, 'all');
    const nw = computeNetWorth(augmented);

    const sumCatExpense = Number(expCats.reduce((acc, c) => acc + c.spent, 0).toFixed(2));
    const sumEnvExpense = Number(envelopes.reduce((acc, e) => acc + e.spent, 0).toFixed(2));
    const sumRuleExpense = Number((rule.needs + rule.wants).toFixed(2));

    // Exact paise parity across all independent calculators (transfer excluded!)
    expect(summary.expense).toBe(86050.75);
    expect(sumCatExpense).toBe(summary.expense);
    expect(sumEnvExpense).toBe(summary.expense);
    expect(sumRuleExpense).toBe(summary.expense);
    expect(summary.netSavings).toBe(Number((summary.income - summary.expense).toFixed(2)));

    // Negative credit card balance must appear in liabilities and reduce net worth accurately
    expect(nw.liabilities).toBeGreaterThanOrEqual(13501.25);
    expect(nw.netWorth).toBe(Number((nw.assets - nw.liabilities).toFixed(2)));

    // CSV export must contain exact baseAmount for USD entry and internal transfer row
    const monthTxs = augmented.transactions.filter((t) => t.date.startsWith(month));
    const csv = exportTransactionsToCsv(
      monthTxs,
      augmented.categories,
      augmented.accounts,
      augmented.members,
      'en'
    );
    expect(csv).toContain('Cloud Family Storage');
    expect(csv).toContain('1050.75');
    expect(csv.split('\n').length).toBe(monthTxs.length + 1);
  });

  it('enforces strict Cloudflare Edge D1 RBAC: blocks advisor writes (403) and scopes dependent reads & merges', async () => {
    const db = freshD1();

    // 1. Admin creates household & uploads seed state with multiple members
    const adminSignup = await callEdgeApi(db, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aarav Patel',
        email: 'aarav@patel.in',
        password: 'strong-password-123',
        role: 'admin',
        householdName: 'Patel Household',
      }),
    });
    expect(adminSignup.status).toBe(200);
    const adminCookie = cookieFrom(adminSignup);

    // 2. Admin creates an advisor invite and a dependent invite
    const advInv = await (
      await callEdgeApi(db, '/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'advisor', email: 'ca@patel.in' }),
      })
    ).json();
    const depInv = await (
      await callEdgeApi(db, '/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'dependent', email: 'leo@patel.in' }),
      })
    ).json();

    const advSignupRes = await callEdgeApi(db, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CA Mehta',
        email: 'ca@patel.in',
        password: 'advisor-password-123',
        inviteCode: (advInv as { invite: { code: string } }).invite.code,
      }),
    });
    const advCookie = cookieFrom(advSignupRes);

    const depSignupRes = await callEdgeApi(db, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Leo Patel',
        email: 'leo@patel.in',
        password: 'dependent-password-123',
        inviteCode: (depInv as { invite: { code: string } }).invite.code,
      }),
    });
    const depCookie = cookieFrom(depSignupRes);
    const depSession = (await depSignupRes.json()) as { session: { memberId: string } };
    const depMemberId = depSession.session.memberId;

    // 3. Admin pushes full household state containing both parent and dependent records
    const seed = createSeedState();
    seed.members.push({
      id: depMemberId,
      name: 'Leo Patel',
      role: 'dependent',
      avatar: '🧒🏽',
      color: '#f59e0b',
      monthlyAllowance: 5000,
    });
    seed.accounts.push({
      id: 'acc-leo-wallet',
      name: 'Leo Pocket Wallet',
      type: 'cash',
      ownerId: depMemberId,
      initialBalance: 1500,
      institution: 'Cash',
      color: '#f59e0b',
      currency: 'INR',
    });
    seed.transactions.push({
      id: 'tx-leo-1',
      type: 'expense',
      amount: 250,
      currency: 'INR',
      baseAmount: 250,
      date: '2026-12-03',
      merchant: 'School Bookstore',
      categoryId: 'cat-kids',
      accountId: 'acc-leo-wallet',
      memberId: depMemberId,
      tags: ['books'],
      note: 'Math workbook',
      status: 'cleared',
      createdAt: '2026-12-03T10:00:00Z',
    });
    seed.goals.push({
      id: 'goal-leo-bike',
      name: 'New Bicycle',
      targetAmount: 12000,
      currentAmount: 3000,
      targetDate: '2027-06-01',
      ownerId: depMemberId,
      category: 'other',
      priority: 'medium',
      icon: '🚲',
      color: '#f59e0b',
    });
    seed.settings.pinHash = 'super-secret-pin-hash';

    const parentTxCountBefore = seed.transactions.filter((tx) => tx.memberId !== depMemberId).length;
    expect(parentTxCountBefore).toBeGreaterThan(5);

    const pushAdmin = await callEdgeApi(db, '/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ baseRevision: 0, state: seed }),
    });
    expect(pushAdmin.status).toBe(200);

    // 4. Advisor MUST receive 403 ADVISOR_READ_ONLY on PUT /api/state, PUT /api/receipts, DELETE /api/receipts
    const advWriteState = await callEdgeApi(db, '/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: advCookie },
      body: JSON.stringify({ baseRevision: 1, state: seed }),
    });
    expect(advWriteState.status).toBe(403);
    expect(((await advWriteState.json()) as { error: string }).error).toBe('ADVISOR_READ_ONLY');

    const advPutReceipt = await callEdgeApi(db, '/api/receipts/rcpt-adv-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: advCookie },
      body: JSON.stringify({ txId: 'tx-101', dataUrl: 'data:image/png;base64,AA==' }),
    });
    expect(advPutReceipt.status).toBe(403);

    const advDelReceipt = await callEdgeApi(db, '/api/receipts/rcpt-adv-1', {
      method: 'DELETE',
      headers: { Cookie: advCookie },
    });
    expect(advDelReceipt.status).toBe(403);

    // 5. Dependent GET /api/state MUST strip ALL parent transactions, accounts, investments, debts, policies, emergencyInfo
    const depGet = await callEdgeApi(db, '/api/state', { headers: { Cookie: depCookie } });
    expect(depGet.status).toBe(200);
    const depJson = (await depGet.json()) as {
      revision: number;
      state: {
        transactions: Array<{ id: string; memberId: string }>;
        accounts: Array<{ id: string; ownerId: string; type: string }>;
        goals: Array<{ id: string; ownerId: string }>;
        members: Array<{ id: string }>;
        investments: unknown[];
        debts: unknown[];
        policies: unknown[];
        emergencyInfo?: unknown;
        settings: { pinHash?: string };
      };
    };
    expect(depJson.state.transactions).toHaveLength(1);
    expect(depJson.state.transactions[0].id).toBe('tx-leo-1');
    expect(depJson.state.transactions.every((t) => t.memberId === depMemberId)).toBe(true);
    expect(depJson.state.accounts.every((a) => a.ownerId === depMemberId || a.type === 'cash')).toBe(
      true
    );
    expect(depJson.state.goals).toHaveLength(1);
    expect(depJson.state.goals[0].id).toBe('goal-leo-bike');
    expect(depJson.state.members).toHaveLength(1);
    expect(depJson.state.investments).toEqual([]);
    expect(depJson.state.debts).toEqual([]);
    expect(depJson.state.policies).toEqual([]);
    expect(depJson.state.emergencyInfo).toBeUndefined();
    expect(depJson.state.settings.pinHash).toBeUndefined();

    // 6. Dependent PUT /api/state adds their own expense while parents' records stay 100% untouched
    const depUpdatedState = {
      ...depJson.state,
      transactions: [
        ...depJson.state.transactions,
        {
          id: 'tx-leo-2',
          type: 'expense',
          amount: 120,
          currency: 'INR',
          baseAmount: 120,
          date: '2026-12-04',
          merchant: 'Canteen Snacks',
          categoryId: 'cat-dining',
          accountId: 'acc-leo-wallet',
          memberId: depMemberId,
          tags: [],
          note: 'Lunch',
          status: 'cleared',
          createdAt: '2026-12-04T10:00:00Z',
        },
      ],
    };
    const depPut = await callEdgeApi(db, '/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: depCookie },
      body: JSON.stringify({ baseRevision: depJson.revision, state: depUpdatedState }),
    });
    expect(depPut.status).toBe(200);

    // Verify Admin still sees ALL parent transactions + Leo's newly added tx-leo-2 + pinHash intact
    const adminCheck = await (
      await callEdgeApi(db, '/api/state', { headers: { Cookie: adminCookie } })
    ).json();
    const adminState = (adminCheck as { state: typeof seed }).state;
    expect(adminState.transactions.filter((tx) => tx.memberId !== depMemberId)).toHaveLength(
      parentTxCountBefore
    );
    expect(adminState.transactions.some((tx) => tx.id === 'tx-leo-2')).toBe(true);
    expect(adminState.settings.pinHash).toBe('super-secret-pin-hash');

    // 7. Reject malformed state payload with negative / NaN amounts
    const malformed = await callEdgeApi(db, '/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        baseRevision: 2,
        state: {
          ...seed,
          transactions: [{ ...seed.transactions[0], amount: -50, baseAmount: -50 }],
        },
      }),
    });
    expect(malformed.status).toBe(400);
    expect(((await malformed.json()) as { error: string }).error).toBe('INVALID_STATE_PAYLOAD');
  });

  it('enforces identical advisor 403 write block on Node SQLite sync server', async () => {
    const srv = createSyncServer({ dbPath: ':memory:', requireAuthForSync: true, disableRateLimit: true });
    servers.push(srv);
    await new Promise<void>((r) => srv.server.listen(0, '127.0.0.1', () => r()));
    const addr = srv.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
    const base = `http://127.0.0.1:${addr.port}`;

    const adminRes = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin',
        email: 'admin@node-rbac.in',
        password: 'password-1234',
        role: 'admin',
      }),
    });
    const adminCookie = cookieFrom(adminRes);
    const inv = (await (
      await fetch(`${base}/api/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'advisor', email: 'adv@node-rbac.in' }),
      })
    ).json()) as { invite: { code: string } };

    const advRes = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CA',
        email: 'adv@node-rbac.in',
        password: 'password-1234',
        inviteCode: inv.invite.code,
      }),
    });
    const advCookie = cookieFrom(advRes);

    const denied = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: advCookie },
      body: JSON.stringify({ baseRevision: 0, state: createSeedState() }),
    });
    expect(denied.status).toBe(403);
    expect(((await denied.json()) as { error: string }).error).toBe('ADVISOR_READ_ONLY');
    expect(getRoleCapabilities('advisor').canWriteLedger).toBe(false);
    expect(getRoleCapabilities('admin').canWriteLedger).toBe(true);
  });

  it('tracks idempotent schema_migrations [1, 2, 3, 4, 5] in both Cloudflare D1 and Node SQLite', async () => {
    const d1 = freshD1();
    await ensureD1Schema(d1);
    // Re-running with force: true must stay 100% idempotent
    await ensureD1Schema(d1, { force: true });
    const d1Store = createD1Store(d1);
    const d1Migs = await d1Store.getAppliedMigrations();
    expect(d1Migs.map((m: { version: number; name: string }) => [m.version, m.name])).toEqual([
      [1, '001_initial_schema'],
      [2, '002_oauth_and_billing_columns'],
      [3, '003_sync_indexes'],
      [4, '004_advisor_grants_and_support_cases'],
      [5, '005_normalized_ledger_and_delta_sync'],
    ]);

    const sqliteStore = createSyncDatabase(':memory:');
    const sqliteMigs = sqliteStore.getAppliedMigrations();
    expect(sqliteMigs.map((m: { version: number; name: string }) => [m.version, m.name])).toEqual([
      [1, '001_initial_schema'],
      [2, '002_oauth_and_billing_columns'],
      [3, '003_sync_indexes'],
      [4, '004_advisor_grants_and_support_cases'],
      [5, '005_normalized_ledger_and_delta_sync'],
    ]);
    sqliteStore.close();
  });

  it('enforces trial expiry downgrade, aligns index.html pricing JSON-LD, and verifies FY 2026-27 Indian tax math', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');

    // Active trial stays 'plus'
    expect(getEffectivePlanTier({ planTier: 'plus', trialEndsAt: '2026-12-20' }, now)).toBe('plus');
    expect(isTrialExpired({ planTier: 'plus', trialEndsAt: '2026-12-20' }, now)).toBe(false);

    // Expired trial downgrades to 'free'
    expect(getEffectivePlanTier({ planTier: 'plus', trialEndsAt: '2026-11-30' }, now)).toBe('free');
    expect(isTrialExpired({ planTier: 'plus', trialEndsAt: '2026-11-30' }, now)).toBe(true);

    // Active paid plan overrides expired trial date
    expect(
      getEffectivePlanTier(
        { planTier: 'plus', trialEndsAt: '2026-11-30', planExpiresAt: '2027-11-30' },
        now
      )
    ).toBe('plus');

    // Expired trial triggers Free tier goal limit cleanly
    const seed = createSeedState();
    seed.settings.planTier = 'plus';
    seed.settings.trialEndsAt = '2020-01-01';
    expect(canCreateGoal(seed).tier).toBe('free');

    // index.html JSON-LD highPrice aligns with PLAN_CATALOG INR launch pricing (₹1 / ₹2)
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    const maxInrRupees = Math.max(PLAN_CATALOG.plus.INR.yearly, PLAN_CATALOG.advisor.INR.yearly) / 100;
    expect(html).toContain(`"highPrice": "${maxInrRupees}"`);

    // FY 2026-27 New Regime: ₹12,75,000 salaried -> ₹12,00,000 taxable -> ₹0 tax via Sec 87A rebate
    const rebateCheck = compareIndianTaxRegimes({
      annualGrossIncome: 1275000,
      deduction80C: 150000,
      deduction80D: 25000,
      hraExemption: 0,
      homeLoanInterest24B: 0,
      nps80CCD1B: 0,
      isSalaried: true,
    });
    expect(rebateCheck.newRegimeTaxableIncome).toBe(1200000);
    expect(rebateCheck.newRegimeTax).toBe(0);
    expect(rebateCheck.recommended).toBe('new');
  });
});
