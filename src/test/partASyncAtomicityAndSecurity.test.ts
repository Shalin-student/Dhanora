// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyncServer, type SyncServerInstance } from '../../server/app.mjs';
import { createD1Store, ensureD1Schema } from '../../server/edge/d1Store.mjs';
import { createSeedState } from '../data/seed';
import { financeReducer } from '../store/financeReducer';
import { pushDeltaChunksWithRetry } from '../features/sync/deltaChunkRunner';
import { hashPasswordPbkdf2, OFFLINE_PBKDF2_ITERATIONS, verifyPasswordHash } from '../utils/security';
import {
  createMockD1Database,
  onRequest,
  pagesMiddleware,
  type MockD1Database,
} from './sqliteD1TestHelper.mjs';

function cookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

describe('Part A (A1-A6) — Atomic D1 CAS, Chunked Retry, All-Collection LWW, Diff PUT & Security', () => {
  const servers: SyncServerInstance[] = [];
  const dbs: MockD1Database[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop();
      if (s) await s.close();
    }
    while (dbs.length > 0) {
      dbs.pop()?.close();
    }
  });

  async function startNode(envOverrides: Record<string, string | undefined> = {}, disableRateLimit = true) {
    const srv = createSyncServer({
      dbPath: ':memory:',
      requireAuthForSync: true,
      disableRateLimit,
      env: {
        NODE_ENV: 'test',
        ALLOW_LIVE_CHARGES: 'false',
        ALLOW_TEST_BILLING: 'true',
        ...envOverrides,
      },
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.server.listen(0, '127.0.0.1', () => resolve()));
    const addr = srv.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
    return { srv, baseUrl: `http://127.0.0.1:${addr.port}` };
  }

  it('A1: enforces single-batch atomic CAS on concurrent D1 deltas (1 winner, 1 409 loser with ZERO rows written) and rejects oversized deltas with 413', async () => {
    const rawDb = createMockD1Database();
    dbs.push(rawDb);
    await ensureD1Schema(rawDb);

    // Seed household at revision 1
    const baseStore = createD1Store(rawDb);
    const seed = createSeedState();
    const seeded = await baseStore.updateSnapshot({
      householdId: 'hh-race',
      baseRevision: 0,
      state: seed,
    });
    expect(seeded.conflict).toBe(false);
    if (!seeded.conflict) expect(seeded.revision).toBe(1);

    // Barrier wrapper on db.batch so TWO concurrent applyDeltaSync calls both read rev=1 BEFORE either batch executes
    let pausedWriteBatches = 0;
    let releaseBarrier!: () => void;
    const barrierPromise = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });
    const interceptedDb = {
      prepare: (sql: string) => rawDb.prepare(sql),
      exec: (sql: string) => rawDb.exec(sql),
      close: () => rawDb.close(),
      async batch(stmts: Array<{ sql?: string }>) {
        const isCasWriteBatch = stmts.some((s) =>
          String(s?.sql || '').includes('sync_cas_guard')
        );
        if (isCasWriteBatch) {
          pausedWriteBatches += 1;
          if (pausedWriteBatches === 2) {
            releaseBarrier();
          }
          await barrierPromise;
        }
        return rawDb.batch(stmts);
      },
    };

    const raceStore = createD1Store(interceptedDb as unknown as MockD1Database);
    const txA = { ...seed.transactions[0], id: 'tx-race-winner-a', merchant: 'Winner A' };
    const txB = { ...seed.transactions[0], id: 'tx-race-loser-b', merchant: 'Loser B' };

    const [resA, resB] = await Promise.allSettled([
      raceStore.applyDeltaSync({
        householdId: 'hh-race',
        baseRevision: 1,
        delta: { upserts: { transactions: [txA] }, deletes: {} },
      }),
      raceStore.applyDeltaSync({
        householdId: 'hh-race',
        baseRevision: 1,
        delta: { upserts: { transactions: [txB] }, deletes: {} },
      }),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === 'fulfilled');
    const rejected = [resA, resB].filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect((rejected[0].reason as { statusCode?: number; message?: string }).statusCode).toBe(409);
    expect((rejected[0].reason as { message?: string }).message).toBe('DELTA_REVISION_RACE');

    // Verify revision advanced to 2 and ONLY the winner's row exists (loser rolled back with ZERO rows written)
    const finalSnap = await baseStore.getSnapshot('hh-race');
    expect(finalSnap.revision).toBe(2);
    const txIds = new Set((finalSnap.state?.transactions ?? []).map((t) => t.id));
    const hasA = txIds.has('tx-race-winner-a');
    const hasB = txIds.has('tx-race-loser-b');
    expect(hasA !== hasB).toBe(true); // XOR: strictly one landed, zero partial rows from loser

    // Oversized delta (>200 statements) is rejected with 413 instead of splitting across multiple transactions
    const hugeTxs = Array.from({ length: 205 }, (_, i) => ({
      ...seed.transactions[0],
      id: `tx-huge-${i}`,
      merchant: `Bulk ${i}`,
    }));
    await expect(
      baseStore.applyDeltaSync({
        householdId: 'hh-race',
        baseRevision: 2,
        delta: { upserts: { transactions: hugeTxs }, deletes: {} },
      })
    ).rejects.toMatchObject({ statusCode: 413, message: 'DELTA_TOO_LARGE_FOR_ATOMIC_BATCH' });

    // Confirm zero rows from the rejected 413 delta landed
    const after413 = await baseStore.getSnapshot('hh-race');
    expect(after413.revision).toBe(2);
    expect(after413.state?.transactions.some((t) => t.id === 'tx-huge-0')).toBe(false);
  });

  it('A2: retries failed delta chunk 2 with backoff up to 3 attempts and never escalates to full PUT on failure', async () => {
    const seed = createSeedState();
    const txs = Array.from({ length: 200 }, (_, i) => ({
      ...seed.transactions[0],
      id: `tx-chunk-${i}`,
      merchant: `Item ${i}`,
    }));

    // Case 1: Chunk 2 (index 1) fails once, succeeds on retry -> all 3 chunks commit sequentially
    const calls1: number[] = [];
    let chunk1Failures = 0;
    const sleepCalls1: number[] = [];
    const res1 = await pushDeltaChunksWithRetry({
      config: {},
      fullDelta: { upserts: { transactions: txs }, deletes: {} },
      initialRevision: 10,
      maxItemsPerChunk: 80,
      maxRetries: 3,
      baseBackoffMs: 100,
      sleepFn: async (ms) => {
        sleepCalls1.push(ms);
      },
      pushFn: vi.fn(async (_cfg, params) => {
        const firstId = (params.delta.upserts?.transactions?.[0] as { id?: string })?.id || '';
        const chunkIdx = firstId === 'tx-chunk-0' ? 0 : firstId === 'tx-chunk-80' ? 1 : 2;
        calls1.push(chunkIdx);
        if (chunkIdx === 1 && chunk1Failures === 0) {
          chunk1Failures += 1;
          return null; // transient network error on chunk 2
        }
        return {
          ok: true,
          revision: params.baseRevision + 1,
          updatedAt: '2026-12-13T10:00:00.000Z',
          appliedCount: params.delta.upserts?.transactions?.length ?? 0,
          conflicts: [],
          serverChanges: {
            sinceRevision: params.baseRevision,
            revision: params.baseRevision + 1,
            updatedAt: '2026-12-13T10:00:00.000Z',
            upserts: {},
            deletes: {},
          },
          activity: [],
        };
      }),
    });
    expect(res1.ok).toBe(true);
    expect(res1.revision).toBe(13);
    expect(calls1).toEqual([0, 1, 1, 2]); // resumed directly at chunk 1 without re-sending chunk 0
    expect(sleepCalls1).toEqual([100]);

    // Case 2: Chunk 2 permanently fails all 3 attempts -> stops cleanly, reports committedRevision=11, never loops back
    const calls2: number[] = [];
    const sleepCalls2: number[] = [];
    const res2 = await pushDeltaChunksWithRetry({
      config: {},
      fullDelta: { upserts: { transactions: txs }, deletes: {} },
      initialRevision: 10,
      maxItemsPerChunk: 80,
      maxRetries: 3,
      baseBackoffMs: 100,
      sleepFn: async (ms) => {
        sleepCalls2.push(ms);
      },
      pushFn: vi.fn(async (_cfg, params) => {
        const firstId = (params.delta.upserts?.transactions?.[0] as { id?: string })?.id || '';
        const chunkIdx = firstId === 'tx-chunk-0' ? 0 : firstId === 'tx-chunk-80' ? 1 : 2;
        calls2.push(chunkIdx);
        if (chunkIdx === 1) {
          return {
            ok: false,
            revision: params.baseRevision,
            updatedAt: '2026-12-13T10:00:00.000Z',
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
            error: 'HTTP_503',
          };
        }
        return {
          ok: true,
          revision: params.baseRevision + 1,
          updatedAt: '2026-12-13T10:00:00.000Z',
          appliedCount: 80,
          conflicts: [],
          serverChanges: {
            sinceRevision: params.baseRevision,
            revision: params.baseRevision + 1,
            updatedAt: '2026-12-13T10:00:00.000Z',
            upserts: {},
            deletes: {},
          },
          activity: [],
        };
      }),
    });
    expect(res2.ok).toBe(false);
    expect(res2.failedChunkIndex).toBe(1);
    expect(res2.committedChunks).toBe(1);
    expect(res2.revision).toBe(11);
    expect(calls2).toEqual([0, 1, 1, 1]);
    expect(sleepCalls2).toEqual([100, 200]); // exponential backoff 100ms, 200ms
  });

  it('A3: stamps updatedAt on every collection in financeReducer and enforces per-item LWW on accounts/goals without blanket clientUpdatedAt', async () => {
    const seed = createSeedState();
    const s1 = financeReducer(seed, {
      type: 'UPSERT_ACCOUNT',
      payload: { ...seed.accounts[0], name: 'Renamed Checking' },
    });
    expect(s1.accounts[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const s2 = financeReducer(s1, {
      type: 'UPSERT_GOAL',
      payload: { ...seed.goals[0], name: 'Updated Goal' },
    });
    expect(s2.goals[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const s3 = financeReducer(s2, {
      type: 'UPSERT_CATEGORY',
      payload: { ...seed.categories[0], name: 'Updated Category' },
    });
    expect(s3.categories[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Verify D1 per-item LWW keeps server account when stale client sends older item.updatedAt (no blanket clientUpdatedAt)
    const db = createMockD1Database();
    dbs.push(db);
    await ensureD1Schema(db);
    const store = createD1Store(db);
    await store.updateSnapshot({ householdId: 'hh-lww', baseRevision: 0, state: seed });

    // Peer updates account at revision 2 (server updated_at = now)
    await store.applyDeltaSync({
      householdId: 'hh-lww',
      baseRevision: 1,
      delta: {
        upserts: {
          accounts: [
            { ...seed.accounts[0], name: 'Peer Newer Account', updatedAt: new Date().toISOString() },
          ],
        },
        deletes: {},
      },
    });

    // Stale client sends an older item.updatedAt (1 hour ago) against baseRevision 1
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    const staleRes = await store.applyDeltaSync({
      householdId: 'hh-lww',
      baseRevision: 1,
      strategy: 'lww',
      delta: {
        upserts: {
          accounts: [{ ...seed.accounts[0], name: 'Stale Overwrite', updatedAt: oneHourAgo }],
        },
        deletes: {},
      },
    });
    expect(staleRes.conflicts[0]).toMatchObject({
      collection: 'accounts',
      id: seed.accounts[0].id,
      resolution: 'server_kept',
    });
    const after = await store.getSnapshot('hh-lww');
    expect(after.state?.accounts[0].name).toBe('Peer Newer Account');
  });

  it('A4: diffs PUT /api/state against stored rows so unchanged rows are NOT rewritten', async () => {
    const rawDb = createMockD1Database();
    dbs.push(rawDb);
    await ensureD1Schema(rawDb);

    const seed = createSeedState();
    const extraTxs = Array.from({ length: 40 }, (_, i) => ({
      ...seed.transactions[0],
      id: `tx-diff-${i}`,
      merchant: `Merchant ${i}`,
    }));
    const fullState = { ...seed, transactions: [...extraTxs, ...seed.transactions] };

    let txWriteStmtCount = 0;
    let writeBatchCount = 0;
    const countedDb = {
      prepare: (sql: string) => rawDb.prepare(sql),
      exec: (sql: string) => rawDb.exec(sql),
      close: () => rawDb.close(),
      async batch(stmts: Array<{ sql?: string }>) {
        const isWrite = stmts.some((s) => String(s?.sql || '').includes('sync_cas_guard'));
        if (isWrite) {
          writeBatchCount += 1;
          for (const s of stmts) {
            if (String(s?.sql || '').includes('INTO ledger_transactions')) {
              txWriteStmtCount += 1;
            }
          }
        }
        return rawDb.batch(stmts);
      },
    };

    const store = createD1Store(countedDb as unknown as MockD1Database);
    await store.updateSnapshot({ householdId: 'hh-diff', baseRevision: 0, state: fullState });

    // Reset counters and modify ONLY 1 transaction out of 40+
    txWriteStmtCount = 0;
    writeBatchCount = 0;
    const mutatedState = {
      ...fullState,
      transactions: fullState.transactions.map((tx) =>
        tx.id === 'tx-diff-5' ? { ...tx, merchant: 'Changed Only Once' } : tx
      ),
    };
    const res = await store.updateSnapshot({
      householdId: 'hh-diff',
      baseRevision: 1,
      state: mutatedState,
    });
    expect(res.conflict).toBe(false);
    expect(writeBatchCount).toBe(1); // single atomic transaction
    expect(txWriteStmtCount).toBe(1); // strictly 1 transaction row rewritten, NOT 40+
  });

  it('A5 & A6: strips tokens from JSON, enforces TRUST_PROXY right-most XFF, supports CF KV rate limit, uses PBKDF2 210k offline & returns real HTTP 404 on unknown paths', async () => {
    // 1. Offline PBKDF2 210k iterations
    const pbkdf2Hash = await hashPasswordPbkdf2('MyFamilyPass123!', 'salt-abc-123');
    expect(pbkdf2Hash.startsWith(`pbkdf2$${OFFLINE_PBKDF2_ITERATIONS}$`)).toBe(true);
    expect(await verifyPasswordHash('MyFamilyPass123!', 'salt-abc-123', pbkdf2Hash)).toEqual({
      valid: true,
      needsUpgrade: false,
    });
    expect(await verifyPasswordHash('WrongPass', 'salt-abc-123', pbkdf2Hash)).toEqual({
      valid: false,
      needsUpgrade: false,
    });

    // 2. Node JSON token stripping + TRUST_PROXY XFF spoofing protection
    const { baseUrl } = await startNode({ TRUST_PROXY: 'false' }, false);
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Anjali', email: 'anjali@patel.in', password: 'Password123!' }),
    });
    expect(signupRes.status).toBe(200);
    const signupJson = (await signupRes.json()) as { session: { token: string } };
    expect(signupJson.session.token).toBe(''); // token stripped from JSON body
    const cookie = cookiePair(signupRes);
    expect(cookie).toContain('hl_session='); // real token ONLY in HttpOnly cookie

    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    expect(((await meRes.json()) as { session: { token: string } }).session.token).toBe('');

    // Spoofing random X-Forwarded-For headers when TRUST_PROXY=false cannot bypass IP rate limit (35/min on /login)
    let hit429 = false;
    for (let i = 0; i < 40; i += 1) {
      const loginTry = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `203.0.113.${i + 1}`,
        },
        body: JSON.stringify({ email: `user${i}@example.com`, password: 'wrong' }),
      });
      if (loginTry.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);

    // 3. Cloudflare Edge KV distributed rate limiter + JSON token stripping
    const d1 = createMockD1Database();
    dbs.push(d1);
    const kvStore = new Map<string, string>();
    const mockKv = {
      async get(key: string) {
        return kvStore.get(key) ?? null;
      },
      async put(key: string, val: string) {
        kvStore.set(key, val);
      },
    };

    const edgeSignup = await onRequest({
      request: new Request('https://hearthledger-7ar.pages.dev/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.7' },
        body: JSON.stringify({ name: 'Kiran', email: 'kiran@patel.in', password: 'Password123!' }),
      }),
      env: { DB: d1, RATE_LIMIT_KV: mockKv, DISABLE_RATE_LIMIT: 'false' },
    });
    expect(edgeSignup.status).toBe(200);
    expect(((await edgeSignup.json()) as { session: { token: string } }).session.token).toBe('');
    expect(kvStore.size).toBeGreaterThan(0); // KV rate-limit counter written

    // Pre-saturate KV bucket for forgot-password -> next call immediately returns 429 from KV
    const windowBucket = Math.floor(Date.now() / 60_000);
    kvStore.set(`rl:forgot:198.51.100.7:${windowBucket}`, '10');
    const kvLimited = await onRequest({
      request: new Request('https://hearthledger-7ar.pages.dev/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.7' },
        body: JSON.stringify({ email: 'kiran@patel.in' }),
      }),
      env: { DB: d1, RATE_LIMIT_KV: mockKv, DISABLE_RATE_LIMIT: 'false' },
    });
    expect(kvLimited.status).toBe(429);

    // 4. Cloudflare Pages middleware returns genuine HTTP 404 + noindex + NO canonical on unknown routes
    const sampleHtml =
      '<!doctype html><html><head><link rel="canonical" href="https://hearthledger-7ar.pages.dev/" /><meta name="robots" content="index, follow" /></head><body></body></html>';
    const nextMock = vi.fn(async () => new Response('OK', { status: 200 }));
    const assetsMock = {
      async fetch() {
        return new Response(sampleHtml, { status: 200, headers: { 'Content-Type': 'text/html' } });
      },
    };

    const res404 = await pagesMiddleware({
      request: new Request('https://hearthledger-7ar.pages.dev/this-route-does-not-exist-xyz'),
      env: { ASSETS: assetsMock },
      next: nextMock,
    });
    expect(res404.status).toBe(404);
    expect(res404.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const html404 = await res404.text();
    expect(html404).toContain('noindex, nofollow');
    expect(html404).not.toContain('rel="canonical"');

    // Known SPA route passes through cleanly with 200
    const resPricing = await pagesMiddleware({
      request: new Request('https://hearthledger-7ar.pages.dev/pricing'),
      env: { ASSETS: assetsMock },
      next: nextMock,
    });
    expect(resPricing.status).toBe(200);
    expect(nextMock).toHaveBeenCalledTimes(1);
  });
});
