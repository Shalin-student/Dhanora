// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import {
  computeHmacHex,
  computePlanExpiryIso,
  createGatewayCheckout,
  isLiveChargesAllowed,
} from '../../server/billing.mjs';
import { createSeedState } from '../data/seed';
import { parseAmountShorthand } from '../utils/amount';
import { computeAccountBalance } from '../utils/calculations';
import { DEFAULT_EXCHANGE_RATES } from '../utils/currency';
import {
  createMockD1Database,
  onRequest,
  type MockD1Database,
} from './sqliteD1TestHelper.mjs';

function cookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

describe('Audit Hardening — P0/P1 Security, Billing, Delta Sync & Financial Math Regressions', () => {
  const servers: SyncServerInstance[] = [];
  const dbs: MockD1Database[] = [];
  const origFetch = globalThis.fetch;

  afterEach(async () => {
    globalThis.fetch = origFetch;
    while (servers.length > 0) {
      const s = servers.pop();
      if (s) await s.close();
    }
    while (dbs.length > 0) {
      dbs.pop()?.close();
    }
  });

  async function startNode(
    envOverrides: Record<string, string | undefined> = {},
    fetchImpl?: typeof fetch
  ) {
    const srv = createSyncServer({
      dbPath: ':memory:',
      requireAuthForSync: true,
      disableRateLimit: true,
      env: {
        NODE_ENV: 'test',
        ALLOW_LIVE_CHARGES: 'false',
        ALLOW_TEST_BILLING: 'true',
        ...envOverrides,
      },
      fetchImpl,
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.server.listen(0, '127.0.0.1', () => resolve()));
    const addr = srv.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
    return { srv, baseUrl: `http://127.0.0.1:${addr.port}` };
  }

  function createD1Caller(envOverrides: Record<string, unknown> = {}) {
    const db = createMockD1Database();
    dbs.push(db);
    return {
      db,
      call: (reqPath: string, init: RequestInit = {}) =>
        onRequest({
          request: new Request(`https://hearthledger-7ar.pages.dev${reqPath}`, init),
          env: {
            DB: db,
            DISABLE_RATE_LIMIT: 'true',
            ALLOW_LIVE_CHARGES: 'false',
            ALLOW_TEST_BILLING: 'true',
            ...envOverrides,
          },
        }),
    };
  }

  it('blocks cross-household admin escalation on /api/invites/accept and locks advisor billing writes on both SQLite and D1', async () => {
    const runScenario = async (
      reqFn: (path: string, init?: RequestInit) => Promise<Response>
    ) => {
      // Admin A creates Household A
      const adminA = await reqFn('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Attacker Admin',
          email: 'adminA@family.in',
          password: 'Password123!',
          householdName: 'Household A',
        }),
      });
      expect(adminA.status).toBe(200);
      const cookieA = cookiePair(adminA);

      // Admin B creates Household B with sensitive state
      const adminB = await reqFn('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Victim Owner',
          email: 'adminB@family.in',
          password: 'Password123!',
          householdName: 'Household B',
        }),
      });
      expect(adminB.status).toBe(200);
      const cookieB = cookiePair(adminB);

      const seedB = createSeedState();
      const putB = await reqFn('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB },
        body: JSON.stringify({ baseRevision: 0, state: seedB }),
      });
      expect(putB.status).toBe(200);

      // Admin B invites Admin A's email as read-only advisor
      const invRes = await reqFn('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB },
        body: JSON.stringify({ role: 'advisor', email: 'adminA@family.in' }),
      });
      const invCode = ((await invRes.json()) as { invite: { code: string } }).invite.code;

      // Admin A accepts Household B's advisor invite
      const acceptRes = await reqFn('/api/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({ code: invCode }),
      });
      expect(acceptRes.status).toBe(200);
      const advisorCookie = cookiePair(acceptRes);
      expect(advisorCookie).toContain('hl_session=');
      expect(advisorCookie).not.toBe(cookieA);

      // Advisor session can READ Household B (emergencyInfo redacted)
      const readB = await reqFn('/api/state', { headers: { Cookie: advisorCookie } });
      expect(readB.status).toBe(200);
      const readBJson = (await readB.json()) as { state: { emergencyInfo?: unknown } };
      expect(readBJson.state.emergencyInfo).toBeUndefined();

      // Advisor session MUST be blocked from mutating state, delta, billing, or deleting Household B
      const writeState = await reqFn('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: advisorCookie },
        body: JSON.stringify({ baseRevision: 1, state: seedB }),
      });
      expect(writeState.status).toBe(403);
      expect(((await writeState.json()) as { error: string }).error).toBe('ADVISOR_READ_ONLY');

      const writeDelta = await reqFn('/api/sync/delta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: advisorCookie },
        body: JSON.stringify({
          baseRevision: 1,
          delta: { upserts: { transactions: [seedB.transactions[0]] }, deletes: {} },
        }),
      });
      expect(writeDelta.status).toBe(403);

      const delAccount = await reqFn('/api/account', {
        method: 'DELETE',
        headers: { Cookie: advisorCookie },
      });
      expect(delAccount.status).toBe(403);
      expect(((await delAccount.json()) as { error: string }).error).toBe('ADMIN_ONLY_DELETE_HOUSEHOLD');

      const billingTrial = await reqFn('/api/billing/trial', {
        method: 'POST',
        headers: { Cookie: advisorCookie },
      });
      expect(billingTrial.status).toBe(403);
      expect(((await billingTrial.json()) as { error: string }).error).toBe('ADVISOR_READ_ONLY');

      // Revoking grant blocks advisor from BOTH /api/state and /api/billing/invoices
      const grantsRes = await reqFn('/api/household/grants', { headers: { Cookie: cookieB } });
      const grants = ((await grantsRes.json()) as { grants: Array<{ id: string }> }).grants;
      const revRes = await reqFn(`/api/household/grants/${grants[0].id}/revoke`, {
        method: 'POST',
        headers: { Cookie: cookieB },
      });
      expect(revRes.status).toBe(200);

      const postRevokeInvoices = await reqFn('/api/billing/invoices', {
        headers: { Cookie: advisorCookie },
      });
      expect(postRevokeInvoices.status).toBe(403);
      expect(((await postRevokeInvoices.json()) as { error: string }).error).toBe('GRANT_REVOKED');
    };

    const { baseUrl } = await startNode();
    await runScenario((p, init) => fetch(`${baseUrl}${p}`, init));

    const { call } = createD1Caller();
    await runScenario(call);
  });

  it('enforces member-scoped receipts, account ownership, and non-null household goal protection for dependents on SQLite and D1', async () => {
    const runScenario = async (
      reqFn: (path: string, init?: RequestInit) => Promise<Response>
    ) => {
      const parentSignup = await reqFn('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Parent',
          email: 'parent@patel.in',
          password: 'Password123!',
          memberId: 'm-alex',
        }),
      });
      const parentCookie = cookiePair(parentSignup);

      const seed = createSeedState();
      const parentTx = {
        ...seed.transactions[0],
        id: 'tx-parent-only',
        memberId: 'm-alex',
        accountId: 'acc-joint',
      };
      const depTx = {
        ...seed.transactions[0],
        id: 'tx-dep-own',
        memberId: 'm-leo',
        accountId: 'acc-cash',
      };
      const householdGoal = {
        id: 'goal-house-shared',
        name: 'Family Home Downpayment',
        targetAmount: 5000000,
        savedAmount: 1000000,
        deadline: '2029-01-01',
        category: 'home',
        color: '#003527',
        icon: '🏡',
      };
      const customSeed = {
        ...seed,
        accounts: [
          {
            id: 'acc-joint',
            name: 'Parent Bank',
            type: 'checking' as const,
            ownerId: 'm-alex',
            initialBalance: 100000,
            color: '#003527',
            currency: 'INR' as const,
          },
          {
            id: 'acc-cash',
            name: 'Pocket Cash',
            type: 'cash' as const,
            ownerId: 'm-leo',
            initialBalance: 5000,
            color: '#0F766E',
            currency: 'INR' as const,
          },
        ],
        goals: [householdGoal],
        transactions: [parentTx, depTx],
      };

      expect(
        (
          await reqFn('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
            body: JSON.stringify({ baseRevision: 0, state: customSeed }),
          })
        ).status
      ).toBe(200);

      // Parent uploads a receipt attached to parent's own transaction
      expect(
        (
          await reqFn('/api/receipts/rcp-parent-secret', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
            body: JSON.stringify({
              txId: 'tx-parent-only',
              fileName: 'salary.png',
              mimeType: 'image/png',
              sizeBytes: 32,
              dataUrl: 'data:image/png;base64,AAAA',
            }),
          })
        ).status
      ).toBe(200);

      // Invite dependent m-leo
      const inv = ((await (
        await reqFn('/api/invites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
          body: JSON.stringify({ role: 'dependent', email: 'leo@patel.in' }),
        })
      ).json()) as { invite: { code: string } }).invite;

      const depSignup = await reqFn('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Leo',
          email: 'leo@patel.in',
          password: 'Password123!',
          memberId: 'm-leo',
          inviteCode: inv.code,
        }),
      });
      const depCookie = cookiePair(depSignup);

      // Dependent cannot list, read, overwrite, or delete parent's receipt
      const depList = await reqFn('/api/receipts', { headers: { Cookie: depCookie } });
      expect(depList.status).toBe(200);
      expect(((await depList.json()) as { receipts: unknown[] }).receipts).toEqual([]);

      expect(
        (await reqFn('/api/receipts/rcp-parent-secret', { headers: { Cookie: depCookie } })).status
      ).toBe(403);

      expect(
        (
          await reqFn('/api/receipts/rcp-parent-secret', {
            method: 'DELETE',
            headers: { Cookie: depCookie },
          })
        ).status
      ).toBe(403);

      // Dependent CAN save and read a receipt on their own transaction
      expect(
        (
          await reqFn('/api/receipts/rcp-dep-own', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Cookie: depCookie },
            body: JSON.stringify({
              txId: 'tx-dep-own',
              fileName: 'snacks.png',
              mimeType: 'image/png',
              sizeBytes: 24,
              dataUrl: 'data:image/png;base64,BBBB',
            }),
          })
        ).status
      ).toBe(200);
      expect(
        (await reqFn('/api/receipts/rcp-dep-own', { headers: { Cookie: depCookie } })).status
      ).toBe(200);

      // Dependent blocked from posting delta tx against parent's bank account
      const badAccountDelta = await reqFn('/api/sync/delta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: depCookie },
        body: JSON.stringify({
          baseRevision: 1,
          delta: {
            upserts: {
              transactions: [
                { ...depTx, id: 'tx-dep-bad-acc', accountId: 'acc-joint', memberId: 'm-leo' },
              ],
            },
            deletes: {},
          },
        }),
      });
      expect(badAccountDelta.status).toBe(403);

      // Dependent blocked from overwriting null-owner household goal
      const badGoalDelta = await reqFn('/api/sync/delta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: depCookie },
        body: JSON.stringify({
          baseRevision: 1,
          delta: {
            upserts: {
              goals: [{ ...householdGoal, ownerId: 'm-leo', savedAmount: 0 }],
            },
            deletes: {},
          },
        }),
      });
      expect(badGoalDelta.status).toBe(403);
    };

    const { baseUrl } = await startNode();
    await runScenario((p, init) => fetch(`${baseUrl}${p}`, init));

    const { call } = createD1Caller();
    await runScenario(call);
  });

  it('enforces fail-closed live billing, Node billing_orders parity, Stripe payment_status check, renewal extension & 7-day refund window', async () => {
    // 1. Fail-closed live charges when ALLOW_LIVE_CHARGES is unset
    expect(isLiveChargesAllowed({})).toBe(false);
    await expect(
      createGatewayCheckout({
        householdId: 'hh-1',
        userEmail: 'u@example.com',
        tier: 'plus',
        billingCycle: 'yearly',
        currency: 'INR',
        baseUrl: 'https://hearthledger-7ar.pages.dev',
        env: {
          NODE_ENV: 'production',
          RAZORPAY_KEY_ID: 'rzp_live_1',
          RAZORPAY_KEY_SECRET: 'rzp_sec_1',
        },
      })
    ).rejects.toMatchObject({ message: 'LIVE_CHARGES_DISABLED', statusCode: 403 });

    // 2. Renewal extends existing expiry instead of discarding remaining days
    const futureExpiry = '2028-06-15';
    const extended = computePlanExpiryIso('yearly', futureExpiry);
    expect(extended > '2029-06-01').toBe(true);

    // 3. Node Razorpay verify enforces server billing_orders tier & Stripe unpaid webhook ignored
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://api.razorpay.com/v1/orders') {
        return new Response(JSON.stringify({ id: 'order_node_locked_1', amount: 100 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('https://api.razorpay.com/v1/payments/') && url.endsWith('/refund')) {
        return new Response(JSON.stringify({ id: 'rfnd_live_999' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(input, init);
    }) as unknown as typeof fetch;
    globalThis.fetch = mockFetch;

    const { srv, baseUrl } = await startNode(
      {
        ALLOW_LIVE_CHARGES: 'true',
        RAZORPAY_KEY_ID: 'rzp_live_key',
        RAZORPAY_KEY_SECRET: 'rzp_live_secret',
        STRIPE_WEBHOOK_SECRET: 'whsec_test_stripe',
      },
      mockFetch
    );

    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Payer', email: 'payer@patel.in', password: 'Password123!' }),
    });
    const hhId = ((await signup.json()) as { session: { householdId: string } }).session.householdId;
    const cookie = cookiePair(signup);

    // Checkout creates server-locked 'plus' order
    const chk = await fetch(`${baseUrl}/api/billing/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ tier: 'plus', billingCycle: 'yearly', currency: 'INR' }),
    });
    expect(chk.status).toBe(200);

    // Attacker tries to claim tier='advisor' during verify -> locked to server order 'plus'!
    const sig = computeHmacHex('order_node_locked_1|pay_live_1', 'rzp_live_secret');
    const ver = await fetch(`${baseUrl}/api/billing/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        razorpay_order_id: 'order_node_locked_1',
        razorpay_payment_id: 'pay_live_1',
        razorpay_signature: sig,
        tier: 'advisor',
        billingCycle: 'yearly',
      }),
    });
    expect(ver.status).toBe(200);
    expect(((await ver.json()) as { household: { planTier: string } }).household.planTier).toBe('plus');

    // Live refund invokes Razorpay refund API and transitions invoice to refund_pending
    const liveRefund = await fetch(`${baseUrl}/api/billing/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: '{}',
    });
    expect(liveRefund.status).toBe(200);
    const liveRefundJson = (await liveRefund.json()) as {
      status: string;
      gatewayRefundId: string;
    };
    expect(liveRefundJson.status).toBe('refund_pending');
    expect(liveRefundJson.gatewayRefundId).toBe('rfnd_live_999');

    // Old invoice (>7 days) is rejected with REFUND_WINDOW_EXPIRED
    const oldDate = new Date(Date.now() - 10 * 86400000).toISOString();
    const oldInvId = srv.store.recordInvoice({
      householdId: hhId,
      provider: 'razorpay-sandbox',
      providerPaymentId: 'pay_old_10d',
      planTier: 'plus',
      billingCycle: 'yearly',
      currency: 'INR',
      amountMinor: 100,
      status: 'sandbox_paid',
      createdAt: oldDate,
    });
    const expiredRefund = await fetch(`${baseUrl}/api/billing/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ invoiceId: oldInvId }),
    });
    expect(expiredRefund.status).toBe(400);
    expect(((await expiredRefund.json()) as { error: string }).error).toBe('REFUND_WINDOW_EXPIRED');

    // Unpaid Stripe checkout.session.completed does NOT upgrade household
    const ts = Math.floor(Date.now() / 1000);
    const unpaidPayload = JSON.stringify({
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_unpaid_1',
          client_reference_id: hhId,
          payment_status: 'unpaid',
          currency: 'usd',
          amount_total: 1500,
          metadata: { householdId: hhId, tier: 'advisor', billingCycle: 'yearly' },
        },
      },
    });
    const stripeSig = `t=${ts},v1=${computeHmacHex(`${ts}.${unpaidPayload}`, 'whsec_test_stripe')}`;
    const whRes = await fetch(`${baseUrl}/api/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': stripeSig },
      body: unpaidPayload,
    });
    expect(whRes.status).toBe(200);
    expect(srv.store.getHousehold(hhId)?.planTier).toBe('free');
  });

  it('protects stale LWW conflicts, handles long Gujarati search queries, parses Gujarati shorthand, converts cross-currency transfers, and blocks bad CORS/Origin', async () => {
    // 1. Gujarati digits & scale words
    expect(parseAmountShorthand('૫૦૦')).toBe(500);
    expect(parseAmountShorthand('૨ લાખ')).toBe(200000);
    expect(parseAmountShorthand('૧.૫ કરોડ')).toBe(15000000);
    expect(parseAmountShorthand('૫૦ હજાર')).toBe(50000);

    // 2. Cross-currency transfer converts USD -> INR on destination account
    const usdAcc = {
      id: 'acc-usd',
      name: 'US Checking',
      type: 'checking' as const,
      ownerId: 'm-alex',
      initialBalance: 1000,
      color: '#003527',
      currency: 'USD' as const,
    };
    const inrAcc = {
      id: 'acc-inr',
      name: 'India NRE',
      type: 'savings' as const,
      ownerId: 'm-alex',
      initialBalance: 0,
      color: '#0F766E',
      currency: 'INR' as const,
    };
    const xferTx = {
      ...createSeedState().transactions[0],
      id: 'tx-xfer-fx',
      type: 'transfer' as const,
      amount: 100,
      currency: 'USD' as const,
      baseAmount: 8450,
      accountId: 'acc-usd',
      toAccountId: 'acc-inr',
      status: 'cleared' as const,
    };
    expect(computeAccountBalance(usdAcc, [xferTx], false, DEFAULT_EXCHANGE_RATES)).toBe(900);
    expect(computeAccountBalance(inrAcc, [xferTx], false, DEFAULT_EXCHANGE_RATES)).toBe(8450);

    // 3. Long Gujarati search query (>50 bytes UTF-8) + LWW omitted timestamp safety + CORS & telemetry origin check
    const { baseUrl } = await startNode();
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Neha', email: 'neha@patel.in', password: 'Password123!' }),
    });
    // Node CORS must NEVER send '*' when Access-Control-Allow-Credentials is 'true'
    expect(signup.headers.get('access-control-allow-origin')).not.toBe('*');
    const cookie = cookiePair(signup);

    // Cross-origin telemetry flood rejected
    const badOrigin = await fetch(`${baseUrl}/api/telemetry/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil-attacker.example' },
      body: JSON.stringify({ message: 'spam', pagePath: '/' }),
    });
    expect(badOrigin.status).toBe(403);

    const seed = createSeedState();
    const guTx = {
      ...seed.transactions[0],
      id: 'tx-guj-1',
      merchant: 'અમદાવાદ ગ્રોસરી સુપરમાર્કેટ બિલ',
      amount: 1200,
      baseAmount: 1200,
    };
    await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ baseRevision: 0, state: { ...seed, transactions: [guTx] } }),
    });

    // Long Gujarati query works without D1/SQLite LIKE length failure
    const longQ = encodeURIComponent('અમદાવાદ ગ્રોસરી સુપરમાર્કેટ બિલ અમદાવાદ');
    const searchRes = await fetch(`${baseUrl}/api/transactions?q=${longQ}`, {
      headers: { Cookie: cookie },
    });
    expect(searchRes.status).toBe(200);
    expect(((await searchRes.json()) as { totalCount: number }).totalCount).toBe(1);

    // Stale LWW edit with NO clientUpdatedAt preserves server row instead of clobbering it
    const update1 = await fetch(`${baseUrl}/api/sync/delta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        baseRevision: 1,
        clientUpdatedAt: new Date().toISOString(),
        delta: { upserts: { transactions: [{ ...guTx, amount: 1500, baseAmount: 1500 }] }, deletes: {} },
      }),
    });
    expect(update1.status).toBe(200);

    const staleOverwrite = await fetch(`${baseUrl}/api/sync/delta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        baseRevision: 1,
        strategy: 'lww',
        delta: { upserts: { transactions: [{ ...guTx, amount: 999, baseAmount: 999 }] }, deletes: {} },
      }),
    });
    expect(staleOverwrite.status).toBe(200);
    const staleJson = (await staleOverwrite.json()) as {
      conflicts: Array<{ id: string; resolution: string }>;
    };
    expect(staleJson.conflicts[0]).toMatchObject({ id: 'tx-guj-1', resolution: 'server_kept' });
  });
});
