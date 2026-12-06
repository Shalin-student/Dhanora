import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createSyncDatabase } from '../server/db.mjs';

const TX_COUNT = 10000;
const MONTH_SPAN = 24;

function buildSyntheticTransactions(count, months) {
  const startYear = 2025;
  const startMonth = 1;
  const categories = ['cat-groceries', 'cat-utilities', 'cat-dining', 'cat-health', 'cat-salary'];
  const accounts = ['acc-hdfc', 'acc-sbi', 'acc-cash'];
  const members = ['m-rajesh', 'm-meera', 'm-aarav'];
  const txs = [];
  let expectedIncomePaise = 0;
  let expectedExpensePaise = 0;
  let expectedRefundPaise = 0;

  for (let i = 0; i < count; i += 1) {
    const monthOffset = i % months;
    const year = startYear + Math.floor((startMonth - 1 + monthOffset) / 12);
    const month = ((startMonth - 1 + monthOffset) % 12) + 1;
    const day = (i % 28) + 1;
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isIncome = i % 20 === 0;
    const isRefund = i % 40 === 19;
    const type = isIncome ? 'income' : isRefund ? 'refund' : 'expense';
    const paise = isIncome ? 450000 + (i % 7) * 50000 : isRefund ? 12550 : 25000 + (i % 35) * 1235;
    const amount = Number((paise / 100).toFixed(2));
    if (type === 'income') expectedIncomePaise += paise;
    else if (type === 'refund') expectedRefundPaise += paise;
    else expectedExpensePaise += paise;

    txs.push({
      id: `tx-bench-${i}`,
      type,
      amount,
      baseAmount: amount,
      currency: 'INR',
      date,
      merchant: type === 'income' ? 'Payroll' : type === 'refund' ? 'Store Refund' : `Merchant ${i % 50}`,
      categoryId: categories[i % categories.length],
      accountId: accounts[i % accounts.length],
      memberId: members[i % members.length],
      status: 'cleared',
      createdAt: `${date}T10:00:00.000Z`,
    });
  }
  return { txs, expectedIncomePaise, expectedExpensePaise, expectedRefundPaise };
}

function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dhanora-bench-'));
  const dbPath = path.join(tempDir, 'bench-10k.db');
  const db = createSyncDatabase(dbPath);

  const { txs, expectedIncomePaise, expectedExpensePaise, expectedRefundPaise } =
    buildSyntheticTransactions(TX_COUNT, MONTH_SPAN);

  const baseState = {
    version: 3,
    transactions: txs,
    accounts: [
      { id: 'acc-hdfc', name: 'HDFC', type: 'checking', currency: 'INR', initialBalance: 100000 },
      { id: 'acc-sbi', name: 'SBI', type: 'savings', currency: 'INR', initialBalance: 250000 },
      { id: 'acc-cash', name: 'Cash', type: 'cash', currency: 'INR', initialBalance: 5000 },
    ],
    categories: [
      { id: 'cat-groceries', name: 'Groceries', type: 'expense', monthlyBudget: 12000 },
      { id: 'cat-utilities', name: 'Utilities', type: 'expense', monthlyBudget: 5000 },
      { id: 'cat-dining', name: 'Dining', type: 'expense', monthlyBudget: 4000 },
      { id: 'cat-health', name: 'Health', type: 'expense', monthlyBudget: 4000 },
      { id: 'cat-salary', name: 'Salary', type: 'income', monthlyBudget: 0 },
    ],
    members: [
      { id: 'm-rajesh', name: 'Rajesh', role: 'admin', avatar: '🧑🏽‍💻', monthlyAllowance: 0 },
      { id: 'm-meera', name: 'Meera', role: 'partner', avatar: '👩🏽‍🎨', monthlyAllowance: 0 },
      { id: 'm-aarav', name: 'Aarav', role: 'dependent', avatar: '🧒🏽', monthlyAllowance: 1500 },
    ],
    recurring: [],
    goals: [],
    debts: [],
    holdings: [],
    sips: [],
    insurancePolicies: [],
    rules: [],
    auditLog: [],
    settings: {
      householdName: 'Benchmark Household',
      baseCurrency: 'INR',
      language: 'en',
      theme: 'light',
      privacyMode: false,
      planTier: 'plus',
    },
  };

  const tWriteStart = performance.now();
  const writeRes = db.updateSnapshot({
    householdId: 'bench-hh',
    baseRevision: 0,
    state: baseState,
    actor: { memberId: 'm-rajesh', memberName: 'Rajesh', memberAvatar: '🧑🏽‍💻' },
    auditEntry: { action: 'seed', summary: 'Seed 10,000 entries', entityType: 'sync' },
  });
  const writeMs = Number((performance.now() - tWriteStart).toFixed(2));
  if (writeRes.conflict) throw new Error('Unexpected write conflict on benchmark');

  const tReadStart = performance.now();
  let lastSnap = null;
  for (let i = 0; i < 20; i += 1) {
    lastSnap = db.getSnapshot('bench-hh');
  }
  const read20xMs = Number((performance.now() - tReadStart).toFixed(2));

  // Verify zero paise drift across 10,000 rows and 24 months
  const tAggStart = performance.now();
  let sumIncomePaise = 0;
  let sumExpensePaise = 0;
  let sumRefundPaise = 0;
  for (const tx of lastSnap.state.transactions) {
    const p = Math.round(Number(tx.baseAmount) * 100);
    if (tx.type === 'income') sumIncomePaise += p;
    else if (tx.type === 'refund') sumRefundPaise += p;
    else if (tx.type === 'expense') sumExpensePaise += p;
  }
  const aggMs = Number((performance.now() - tAggStart).toFixed(2));

  // Verify JSON export payload size and timing
  const tExportStart = performance.now();
  const exportedJson = JSON.stringify(lastSnap.state);
  const exportMs = Number((performance.now() - tExportStart).toFixed(2));

  const memMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));
  const payloadKb = Number((Buffer.byteLength(exportedJson, 'utf8') / 1024).toFixed(1));

  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });

  if (
    lastSnap.state.transactions.length !== TX_COUNT ||
    sumIncomePaise !== expectedIncomePaise ||
    sumExpensePaise !== expectedExpensePaise ||
    sumRefundPaise !== expectedRefundPaise
  ) {
    throw new Error('Paise aggregation mismatch in 10k benchmark');
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        txCount: TX_COUNT,
        monthSpan: MONTH_SPAN,
        write10kMs: writeMs,
        read20xMs,
        avgReadMs: Number((read20xMs / 20).toFixed(2)),
        agg10kMs: aggMs,
        exportJsonMs: exportMs,
        payloadKb,
        rssMb: memMb,
        paiseParityExact: true,
      },
      null,
      2
    )
  );
}

run();
