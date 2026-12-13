import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
export { onRequest } from '../../functions/api/[[path]].js';
export { onRequest as pagesMiddleware } from '../../functions/_middleware.js';
export { computeHmacHexWeb } from '../../server/edge/billingCore.mjs';

export function createLegacyPreOAuthSqliteFile() {
  const dir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-oauth-mig-'));
  const dbPath = path.join(dir, 'legacy.db');
  const legacySqlite = new DatabaseSync(dbPath);
  legacySqlite.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL DEFAULT 'default',
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      member_id TEXT NOT NULL,
      avatar TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  legacySqlite.close();
  return {
    dbPath,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function createLegacyPreNormalizedSqliteFile({
  householdId = 'hh-legacy-1',
  householdName = 'Patel Parivar',
  state,
  revision = 7,
}) {
  const dir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-norm-mig-'));
  const dbPath = path.join(dir, 'legacy-norm.db');
  const legacySqlite = new DatabaseSync(dbPath);
  legacySqlite.exec(`
    CREATE TABLE households (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      plan_tier TEXT NOT NULL DEFAULT 'plus',
      plan_status TEXT NOT NULL DEFAULT 'active',
      billing_cycle TEXT NOT NULL DEFAULT 'yearly',
      trial_ends_at TEXT,
      plan_expires_at TEXT,
      billing_provider TEXT,
      external_customer_id TEXT,
      external_subscription_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE household_state (
      id TEXT PRIMARY KEY,
      revision INTEGER NOT NULL DEFAULT 0,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by_member_id TEXT,
      updated_by_name TEXT
    );
  `);
  const stamp = '2026-12-06T08:00:00.000Z';
  legacySqlite
    .prepare('INSERT INTO households (id, name, plan_tier, plan_status, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(householdId, householdName, 'plus', 'active', stamp);
  legacySqlite
    .prepare(
      'INSERT INTO household_state (id, revision, state_json, updated_at, updated_by_member_id, updated_by_name) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(householdId, revision, JSON.stringify(state), stamp, 'm-alex', 'Alex');
  legacySqlite.close();
  return {
    dbPath,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function createMockD1Database() {
  const sqlite = new DatabaseSync(':memory:');

  class MockPreparedStatement {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...args) {
      return new MockPreparedStatement(this.sql, args);
    }
    async first() {
      const stmt = sqlite.prepare(this.sql);
      return stmt.get(...this.params) ?? null;
    }
    async all() {
      const stmt = sqlite.prepare(this.sql);
      return { results: stmt.all(...this.params), success: true };
    }
    async run() {
      const stmt = sqlite.prepare(this.sql);
      const info = stmt.run(...this.params);
      return {
        success: true,
        meta: {
          changes: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
        },
      };
    }
  }

  let txQueue = Promise.resolve();

  return {
    prepare(sql) {
      return new MockPreparedStatement(sql);
    },
    batch(statements) {
      const runBatch = async () => {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
          const out = [];
          for (const s of statements) {
            const upper = s.sql.trim().toUpperCase();
            if (upper.startsWith('SELECT')) {
              out.push(await s.all());
            } else {
              out.push(await s.run());
            }
          }
          sqlite.exec('COMMIT');
          return out;
        } catch (err) {
          try {
            sqlite.exec('ROLLBACK');
          } catch {
            // ignore
          }
          throw err;
        }
      };
      const next = txQueue.then(runBatch, runBatch);
      txQueue = next.catch(() => {});
      return next;
    },
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1 };
    },
    close() {
      sqlite.close();
    },
  };
}
