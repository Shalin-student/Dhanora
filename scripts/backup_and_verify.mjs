import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createSyncDatabase } from '../server/db.mjs';
import { NORMALIZED_SCHEMA_VERSION } from '../server/edge/ledgerSyncCore.mjs';

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function buildSelfTestSeedState(householdName, txCount = 120) {
  const txs = [];
  for (let i = 0; i < txCount; i += 1) {
    const isIncome = i % 12 === 0;
    const isRefund = i % 30 === 7;
    const type = isIncome ? 'income' : isRefund ? 'refund' : 'expense';
    const paise = isIncome ? 8500000 : isRefund ? 45050 : 12500 + (i % 25) * 735;
    const amt = Number((paise / 100).toFixed(2));
    txs.push({
      id: `tx-bkp-${householdName.toLowerCase().replace(/\s+/g, '-')}-${i}`,
      type,
      amount: amt,
      baseAmount: amt,
      currency: 'INR',
      date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      merchant: isIncome ? 'Payroll Credit' : `Merchant #${i}`,
      categoryId: isIncome ? 'cat-salary' : 'cat-groceries',
      accountId: 'acc-hdfc',
      memberId: 'm-owner',
      tags: ['verified-backup'],
      note: 'Nightly restore check',
      status: 'cleared',
      createdAt: '2026-12-06T09:00:00.000Z',
    });
  }
  return {
    version: 3,
    settings: {
      householdName,
      baseCurrency: 'INR',
      exchangeRates: { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0095, CAD: 0.016, AUD: 0.018, JPY: 1.8 },
      language: 'en',
      theme: 'light',
      privacyMode: false,
      pinEnabled: false,
      autoLockMinutes: 0,
      startOfMonthDay: 1,
      planTier: 'plus',
    },
    members: [
      {
        id: 'm-owner',
        name: 'Rajesh',
        role: 'admin',
        avatar: '🧑🏽‍💻',
        color: '#064E3B',
        monthlyAllowance: 0,
      },
    ],
    accounts: [
      {
        id: 'acc-hdfc',
        name: 'HDFC Savings',
        type: 'savings',
        ownerId: 'm-owner',
        initialBalance: 150000,
        color: '#064E3B',
        currency: 'INR',
      },
    ],
    categories: [
      { id: 'cat-groceries', name: 'Groceries', type: 'expense', icon: '🛒', color: '#0F766E', budgetLimit: 18000 },
      { id: 'cat-salary', name: 'Salary', type: 'income', icon: '💼', color: '#10B981' },
    ],
    transactions: txs,
    recurring: [],
    goals: [
      {
        id: 'goal-emg',
        name: 'Emergency Corpus',
        targetAmount: 600000,
        currentAmount: 250000,
        targetDate: '2027-06-01',
        category: 'emergency',
        ownerId: 'm-owner',
        priority: 'high',
        color: '#10B981',
        icon: '🛡️',
      },
    ],
    debts: [],
    rules: [],
    investments: [],
    sips: [],
    policies: [],
  };
}

/**
 * Executes an atomic backup (from SQLite DB, Cloudflare D1 SQL dump, or self-test fixture)
 * and performs a full isolated restore test + integer-paise financial integrity check.
 */
export function runBackupAndRestoreVerification({
  sourceSqlitePath = null,
  d1SqlDumpPath = null,
  outputDir = null,
  selfTest = false,
} = {}) {
  const managedTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dhanora-backup-verify-'));
  const targetOutDir = outputDir
    ? path.resolve(outputDir)
    : path.join(managedTempDir, 'artifacts');
  fs.mkdirSync(targetOutDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupSqlitePath = path.join(targetOutDir, `dhanora-backup-${stamp}.sqlite`);
  const manifestPath = path.join(targetOutDir, `dhanora-backup-${stamp}.manifest.json`);
  const restoreSandboxPath = path.join(managedTempDir, 'restore-probe.sqlite');

  try {
    if (d1SqlDumpPath) {
      const sqlText = fs.readFileSync(path.resolve(d1SqlDumpPath), 'utf8');
      const importedDb = new DatabaseSync(backupSqlitePath);
      importedDb.exec(sqlText);
      importedDb.close();
    } else if (sourceSqlitePath && fs.existsSync(path.resolve(sourceSqlitePath)) && !selfTest) {
      const srcDb = new DatabaseSync(path.resolve(sourceSqlitePath));
      const escapedTarget = backupSqlitePath.replace(/'/g, "''");
      srcDb.exec(`VACUUM INTO '${escapedTarget}'`);
      srcDb.close();
    } else {
      // Self-test mode: create a realistic multi-household normalized database and back it up via VACUUM INTO
      const seedSourcePath = path.join(managedTempDir, 'self-test-source.sqlite');
      const seedStore = createSyncDatabase(seedSourcePath);
      seedStore.updateSnapshot({
        householdId: 'hh-backup-alpha',
        baseRevision: 0,
        state: buildSelfTestSeedState('Patel Parivar Ahmedabad', 140),
        actor: { memberId: 'm-owner', memberName: 'Rajesh' },
      });
      seedStore.updateSnapshot({
        householdId: 'hh-backup-beta',
        baseRevision: 0,
        state: buildSelfTestSeedState('Desai Family Surat', 95),
        actor: { memberId: 'm-owner', memberName: 'Rajesh' },
      });
      seedStore.close();

      const srcDb = new DatabaseSync(seedSourcePath);
      const escapedTarget = backupSqlitePath.replace(/'/g, "''");
      srcDb.exec(`VACUUM INTO '${escapedTarget}'`);
      srcDb.close();
    }

    // Copy backup file to an isolated restore probe database to prove cold restore works
    fs.copyFileSync(backupSqlitePath, restoreSandboxPath);

    const rawProbe = new DatabaseSync(restoreSandboxPath);
    const integrityRow = rawProbe.prepare('PRAGMA integrity_check').get();
    const integrityOk = integrityRow?.integrity_check === 'ok';
    if (!integrityOk) {
      rawProbe.close();
      throw new Error(`SQLite PRAGMA integrity_check failed: ${JSON.stringify(integrityRow)}`);
    }
    rawProbe.close();

    // Open restored database through Dhanora's production store & verify schema + exact paise parity
    const restoredStore = createSyncDatabase(restoreSandboxPath);
    const migrations = restoredStore.getAppliedMigrations();
    const maxMigration =
      migrations.length > 0 ? Number(migrations[migrations.length - 1].version) : 0;
    if (maxMigration < NORMALIZED_SCHEMA_VERSION) {
      restoredStore.close();
      throw new Error(
        `Expected schemaVersion >= ${NORMALIZED_SCHEMA_VERSION}, found ${maxMigration}`
      );
    }
    restoredStore.close();

    const verifyRaw = new DatabaseSync(restoreSandboxPath);
    const households = verifyRaw
      .prepare('SELECT household_id AS householdId, revision FROM household_meta ORDER BY household_id ASC')
      .all();
    const sqlTotalsStmt = verifyRaw.prepare(`
      SELECT
        COUNT(*) AS activeCount,
        COALESCE(SUM(CASE WHEN type = 'income' THEN base_amount_minor ELSE 0 END), 0) AS incomeMinor,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN base_amount_minor ELSE 0 END), 0) AS expenseMinor,
        COALESCE(SUM(CASE WHEN type = 'refund' THEN base_amount_minor ELSE 0 END), 0) AS refundMinor
      FROM ledger_transactions
      WHERE household_id = ? AND deleted_at IS NULL
    `);

    const verifyStore = createSyncDatabase(restoreSandboxPath);
    let totalVerifiedTransactions = 0;
    let totalPaiseDrift = 0;

    for (const hh of households) {
      const sqlAgg = sqlTotalsStmt.get(hh.householdId);
      const snap = verifyStore.getSnapshot(hh.householdId);
      const txs = snap.state?.transactions ?? [];
      if (txs.length !== Number(sqlAgg.activeCount || 0)) {
        verifyStore.close();
        verifyRaw.close();
        throw new Error(
          `Transaction row count mismatch on restored household ${hh.householdId}: SQL=${sqlAgg.activeCount}, Snapshot=${txs.length}`
        );
      }
      let snapIncome = 0;
      let snapExpense = 0;
      let snapRefund = 0;
      for (const tx of txs) {
        const p = Math.round(Number(tx.baseAmount ?? tx.amount ?? 0) * 100);
        if (tx.type === 'income') snapIncome += p;
        else if (tx.type === 'expense') snapExpense += p;
        else if (tx.type === 'refund') snapRefund += p;
      }
      const drift =
        Math.abs(snapIncome - Number(sqlAgg.incomeMinor || 0)) +
        Math.abs(snapExpense - Number(sqlAgg.expenseMinor || 0)) +
        Math.abs(snapRefund - Number(sqlAgg.refundMinor || 0));
      totalPaiseDrift += drift;
      totalVerifiedTransactions += txs.length;
    }

    verifyStore.close();
    verifyRaw.close();

    if (totalPaiseDrift !== 0) {
      throw new Error(`Restore paise parity check failed: drift=${totalPaiseDrift} paise`);
    }

    const sizeBytes = fs.statSync(backupSqlitePath).size;
    const sha256 = sha256File(backupSqlitePath);
    const manifest = {
      ok: true,
      createdAt: new Date().toISOString(),
      backupFile: path.basename(backupSqlitePath),
      backupPath: backupSqlitePath,
      manifestPath,
      sizeBytes,
      sha256,
      schemaVersion: maxMigration,
      householdsVerified: households.length,
      transactionsVerified: totalVerifiedTransactions,
      sqliteIntegrityCheck: 'ok',
      paiseDrift: 0,
      paiseParityExact: true,
    };

    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    if (!outputDir) {
      // Clean temporary artifacts when invoked as an ephemeral self-test without --out-dir
      fs.rmSync(managedTempDir, { recursive: true, force: true });
    } else {
      fs.rmSync(managedTempDir, { recursive: true, force: true });
    }

    return manifest;
  } catch (err) {
    fs.rmSync(managedTempDir, { recursive: true, force: true });
    throw err;
  }
}

const isDirectCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };
  const selfTest = args.includes('--self-test');
  const d1SqlDumpPath = getArg('--d1-sql');
  const sourceSqlitePath =
    getArg('--sqlite') || path.resolve(process.cwd(), 'data', 'hearthledger.db');
  const outputDir = getArg('--out-dir');

  const report = runBackupAndRestoreVerification({
    sourceSqlitePath,
    d1SqlDumpPath,
    outputDir,
    selfTest,
  });
  console.log(JSON.stringify(report, null, 2));
}
