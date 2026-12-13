import { randomHex, safeHexEqual, sha256Hex } from './billingCore.mjs';
import {
  ENTITY_KINDS,
  assembleStateFromRows,
  buildTransactionSearchQuery,
  evaluateEntryConflict,
  mapAccountToRow,
  mapBudgetToRow,
  mapCategoryToRow,
  mapEntityToRow,
  mapGoalToRow,
  mapTransactionToRow,
  normalizeStateToRows,
  packChangesRows,
} from './ledgerSyncCore.mjs';
import { hashPasswordAdaptive, verifyPasswordAdaptive } from './passwordCore.mjs';
import { generateSupportRefCode, redactSupportMessage } from './supportCore.mjs';

async function runBatchChunked(db, statements, chunkSize = 200) {
  if (!statements || statements.length === 0) return;
  for (let i = 0; i < statements.length; i += chunkSize) {
    await db.batch(statements.slice(i, i + chunkSize));
  }
}

const SCHEMA_MIGRATIONS_DDL = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`;

const DDL_STATEMENTS = [
  SCHEMA_MIGRATIONS_DDL,
  `CREATE TABLE IF NOT EXISTS households (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    plan_tier TEXT NOT NULL DEFAULT 'free',
    plan_status TEXT NOT NULL DEFAULT 'active',
    billing_cycle TEXT NOT NULL DEFAULT 'yearly',
    trial_ends_at TEXT,
    plan_expires_at TEXT,
    billing_provider TEXT,
    external_customer_id TEXT,
    external_subscription_id TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS household_state (
    id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL DEFAULT 0,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by_member_id TEXT,
    updated_by_name TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS receipts (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL DEFAULT 'default',
    tx_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    data_url TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL DEFAULT 'default',
    member_id TEXT NOT NULL,
    member_name TEXT NOT NULL,
    member_avatar TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL DEFAULT 'default',
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    member_id TEXT NOT NULL,
    avatar TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    auth_provider TEXT NOT NULL DEFAULT 'password',
    google_sub TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    household_id TEXT NOT NULL,
    role TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    role TEXT NOT NULL,
    invited_email TEXT,
    created_by_user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_by_user_id TEXT,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS billing_invoices (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_payment_id TEXT UNIQUE,
    provider_order_id TEXT,
    plan_tier TEXT NOT NULL,
    billing_cycle TEXT NOT NULL,
    currency TEXT NOT NULL,
    amount_minor INTEGER NOT NULL,
    gst_number TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS billing_orders (
    order_id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    plan_tier TEXT NOT NULL,
    billing_cycle TEXT NOT NULL,
    currency TEXT NOT NULL,
    amount_minor INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS feedback_messages (
    id TEXT PRIMARY KEY,
    household_id TEXT,
    user_id TEXT,
    user_email TEXT,
    user_name TEXT,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    page_view TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS advisor_grants (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    advisor_user_id TEXT NOT NULL,
    advisor_email TEXT NOT NULL,
    advisor_name TEXT NOT NULL,
    granted_by_user_id TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    granted_at TEXT NOT NULL,
    revoked_at TEXT,
    revoked_by_user_id TEXT,
    UNIQUE(household_id, advisor_user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS support_cases (
    id TEXT PRIMARY KEY,
    ref_code TEXT UNIQUE NOT NULL,
    household_id TEXT,
    user_id TEXT,
    category TEXT NOT NULL,
    message_redacted TEXT NOT NULL,
    app_version TEXT,
    page_path TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    operator_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS support_audit_log (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
  )`,
];

const INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_receipts_tx ON receipts (tx_id)`,
  `CREATE INDEX IF NOT EXISTS idx_receipts_hh ON receipts (household_id, tx_id)`,
  `CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log (household_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users (email)`,
  `CREATE INDEX IF NOT EXISTS idx_users_hh ON users (household_id)`,
  `CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_invites_hh ON invites (household_id)`,
  `CREATE INDEX IF NOT EXISTS idx_invoices_hh ON billing_invoices (household_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_hh ON billing_orders (household_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_resets_email ON password_resets (email, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_feedback_hh ON feedback_messages (household_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_advisor_grants_adv ON advisor_grants (advisor_user_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_advisor_grants_hh ON advisor_grants (household_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_support_cases_status ON support_cases (status, created_at DESC)`,
];

const MIGRATION4_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS advisor_grants (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    advisor_user_id TEXT NOT NULL,
    advisor_email TEXT NOT NULL,
    advisor_name TEXT NOT NULL,
    granted_by_user_id TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    granted_at TEXT NOT NULL,
    revoked_at TEXT,
    revoked_by_user_id TEXT,
    UNIQUE(household_id, advisor_user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS support_cases (
    id TEXT PRIMARY KEY,
    ref_code TEXT UNIQUE NOT NULL,
    household_id TEXT,
    user_id TEXT,
    category TEXT NOT NULL,
    message_redacted TEXT NOT NULL,
    app_version TEXT,
    page_path TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    operator_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS support_audit_log (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_advisor_grants_adv ON advisor_grants (advisor_user_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_advisor_grants_hh ON advisor_grants (household_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_support_cases_status ON support_cases (status, created_at DESC)`,
];

const MIGRATION5_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS household_meta (
    household_id TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 3,
    revision INTEGER NOT NULL DEFAULT 0,
    settings_json TEXT NOT NULL,
    emergency_json TEXT,
    extra_json TEXT,
    updated_at TEXT NOT NULL,
    updated_by_member_id TEXT,
    updated_by_name TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_accounts (
    household_id TEXT NOT NULL,
    id TEXT NOT NULL,
    sort_index INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    owner_id TEXT,
    currency TEXT NOT NULL,
    initial_balance_minor INTEGER NOT NULL DEFAULT 0,
    credit_limit_minor INTEGER,
    is_archived INTEGER NOT NULL DEFAULT 0,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_categories (
    household_id TEXT NOT NULL,
    id TEXT NOT NULL,
    sort_index INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    icon TEXT,
    color TEXT,
    bucket TEXT,
    budget_limit_minor INTEGER,
    rollover INTEGER NOT NULL DEFAULT 0,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_budgets (
    household_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    bucket TEXT,
    limit_minor INTEGER NOT NULL DEFAULT 0,
    rollover INTEGER NOT NULL DEFAULT 0,
    period TEXT NOT NULL DEFAULT 'monthly',
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, category_id)
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_goals (
    household_id TEXT NOT NULL,
    id TEXT NOT NULL,
    sort_index INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    target_minor INTEGER NOT NULL DEFAULT 0,
    current_minor INTEGER NOT NULL DEFAULT 0,
    target_date TEXT,
    category TEXT,
    linked_account_id TEXT,
    owner_id TEXT,
    priority TEXT,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_transactions (
    household_id TEXT NOT NULL,
    id TEXT NOT NULL,
    sort_index INTEGER NOT NULL DEFAULT 0,
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    amount_minor INTEGER NOT NULL DEFAULT 0,
    base_amount_minor INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL,
    merchant TEXT NOT NULL,
    category_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    to_account_id TEXT,
    member_id TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT,
    tags_text TEXT,
    created_at TEXT,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_entities (
    household_id TEXT NOT NULL,
    entity_kind TEXT NOT NULL,
    id TEXT NOT NULL,
    sort_index INTEGER NOT NULL DEFAULT 0,
    owner_id TEXT,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (household_id, entity_kind, id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_date ON ledger_transactions (household_id, deleted_at, date DESC, id)`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_cat ON ledger_transactions (household_id, deleted_at, category_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_acc ON ledger_transactions (household_id, deleted_at, account_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_mem ON ledger_transactions (household_id, deleted_at, member_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_merchant ON ledger_transactions (household_id, deleted_at, merchant)`,
  `CREATE INDEX IF NOT EXISTS idx_ltx_hh_rev ON ledger_transactions (household_id, revision)`,
  `CREATE INDEX IF NOT EXISTS idx_lacc_hh_rev ON ledger_accounts (household_id, revision)`,
  `CREATE INDEX IF NOT EXISTS idx_lcat_hh_rev ON ledger_categories (household_id, revision)`,
  `CREATE INDEX IF NOT EXISTS idx_lbud_hh_rev ON ledger_budgets (household_id, revision)`,
  `CREATE INDEX IF NOT EXISTS idx_lgoal_hh_rev ON ledger_goals (household_id, revision)`,
  `CREATE INDEX IF NOT EXISTS idx_lent_hh_rev ON ledger_entities (household_id, revision)`,
];

const SYNC_CAS_GUARD_DDL = `CREATE TABLE IF NOT EXISTS sync_cas_guard (
  ok INTEGER NOT NULL CHECK (ok = 1)
)`;

const MAX_ATOMIC_BATCH_STATEMENTS = 200;

const initializedDbs = new WeakMap();

export async function ensureD1Schema(db, options = {}) {
  let promise = options.force ? null : initializedDbs.get(db);
  if (!promise) {
    promise = (async () => {
      await db.prepare(SCHEMA_MIGRATIONS_DDL).run();
      const appliedRes = await db
        .prepare('SELECT version, name, applied_at AS appliedAt FROM schema_migrations ORDER BY version ASC')
        .all();
      const applied = new Set((appliedRes?.results ?? []).map((r) => Number(r.version)));
      const stamp = new Date().toISOString();

      // Migration 1: Core tables & default household
      if (!applied.has(1)) {
        const statements = [
          ...DDL_STATEMENTS.map((sql) => db.prepare(sql)),
          db
            .prepare(
              `INSERT INTO households (id, name, plan_tier, plan_status, created_at)
               VALUES (?, ?, 'free', 'active', ?)
               ON CONFLICT(id) DO NOTHING`
            )
            .bind('default', 'Shared Household', stamp),
          db
            .prepare(
              `INSERT INTO schema_migrations (version, name, applied_at)
               VALUES (1, '001_initial_schema', ?)
               ON CONFLICT(version) DO NOTHING`
            )
            .bind(stamp),
        ];
        await db.batch(statements);
      }

      // Migration 2: OAuth & multi-tenant columns for pre-existing databases
      if (!applied.has(2)) {
        const colRes = await db.prepare('PRAGMA table_info(users)').all();
        const existingCols = new Set((colRes?.results ?? []).map((c) => c.name));
        if (!existingCols.has('auth_provider')) {
          try {
            await db
              .prepare("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password'")
              .run();
          } catch (err) {
            if (!String(err?.message || '').toLowerCase().includes('duplicate column')) {
              throw err;
            }
          }
        }
        if (!existingCols.has('google_sub')) {
          try {
            await db.prepare('ALTER TABLE users ADD COLUMN google_sub TEXT').run();
          } catch (err) {
            if (!String(err?.message || '').toLowerCase().includes('duplicate column')) {
              throw err;
            }
          }
        }
        await db
          .prepare(
            `INSERT INTO schema_migrations (version, name, applied_at)
             VALUES (2, '002_oauth_and_billing_columns', ?)
             ON CONFLICT(version) DO NOTHING`
          )
          .bind(stamp)
          .run();
      }

      // Migration 3: Sync, session & OAuth composite indexes
      if (!applied.has(3)) {
        await db.batch([
          ...INDEX_STATEMENTS.map((sql) => db.prepare(sql)),
          db
            .prepare(
              `INSERT INTO schema_migrations (version, name, applied_at)
               VALUES (3, '003_sync_indexes', ?)
               ON CONFLICT(version) DO NOTHING`
            )
            .bind(stamp),
        ]);
      }

      // Migration 4: Revocable multi-client advisor grants & redacted support cases
      if (!applied.has(4)) {
        await db.batch([
          ...MIGRATION4_STATEMENTS.map((sql) => db.prepare(sql)),
          db
            .prepare(
              `INSERT INTO schema_migrations (version, name, applied_at)
               VALUES (4, '004_advisor_grants_and_support_cases', ?)
               ON CONFLICT(version) DO NOTHING`
            )
            .bind(stamp),
        ]);
      }

      // Migration 5: Normalized relational ledger tables, delta sync & SQL search indexes
      if (!applied.has(5)) {
        await db.batch([
          ...MIGRATION5_STATEMENTS.map((sql) => db.prepare(sql)),
          db
            .prepare(
              `INSERT INTO schema_migrations (version, name, applied_at)
               VALUES (5, '005_normalized_ledger_and_delta_sync', ?)
               ON CONFLICT(version) DO NOTHING`
            )
            .bind(stamp),
        ]);
      }

      // Ensure atomic CAS guard table exists on both fresh and already-migrated v5 databases
      await db.prepare(SYNC_CAS_GUARD_DDL).run();
    })().catch((err) => {
      initializedDbs.delete(db);
      throw err;
    });
    initializedDbs.set(db, promise);
  }
  await promise;
}

function nowIso() {
  return new Date().toISOString();
}

function roleAvatarFallback(role) {
  if (role === 'partner') return '👩🏽‍🎨';
  if (role === 'dependent') return '🧒🏽';
  if (role === 'advisor') return '💼';
  return '🧑🏽‍💻';
}

function resolveEmojiAvatar(avatarUrl, role) {
  const trimmed = String(avatarUrl || '').trim();
  if (trimmed && trimmed.length <= 16 && !/^(?:https?:|data:|javascript:)/i.test(trimmed)) {
    return trimmed;
  }
  return roleAvatarFallback(role);
}

async function hashUserPassword(password, salt) {
  return hashPasswordAdaptive(password, salt);
}

function stripInlineReceipts(state) {
  if (!state || !Array.isArray(state.transactions)) return state;
  return {
    ...state,
    transactions: state.transactions.map((tx) => {
      if (!tx || !tx.receiptDataUrl) return tx;
      const { receiptDataUrl: _omitted, ...rest } = tx;
      return rest;
    }),
  };
}

function buildSessionPayload(row, token) {
  return {
    token,
    userId: row.userId ?? row.id,
    householdId: row.householdId,
    householdName: row.householdName,
    name: row.name,
    email: row.email,
    role: row.role,
    memberId: row.memberId,
    avatar: row.avatar,
    planTier: row.planTier ?? 'free',
    planStatus: row.planStatus ?? 'active',
    trialEndsAt: row.trialEndsAt ?? undefined,
    planExpiresAt: row.planExpiresAt ?? undefined,
    isDemo: false,
  };
}

export function createD1Store(db) {
  async function getHousehold(householdId) {
    return (
      (await db
        .prepare(
          `SELECT id, name, plan_tier AS planTier, plan_status AS planStatus,
                  billing_cycle AS billingCycle, trial_ends_at AS trialEndsAt,
                  plan_expires_at AS planExpiresAt, billing_provider AS billingProvider,
                  created_at AS createdAt
           FROM households WHERE id = ?`
        )
        .bind(householdId)
        .first()) ?? null
    );
  }

  async function listActivity(householdId) {
    const res = await db
      .prepare(
        `SELECT id, member_id AS memberId, member_name AS memberName, member_avatar AS memberAvatar,
                action, summary, entity_type AS entityType, created_at AS createdAt
         FROM activity_log
         WHERE household_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 100`
      )
      .bind(householdId)
      .all();
    return res.results ?? [];
  }

  async function createSession({ userId, householdId, role, ttlDays = 14 }) {
    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlDays * 86400000).toISOString();
    await db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, household_id, role, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(tokenHash, userId, householdId, role, expiresAt, now.toISOString())
      .run();
    return { token: rawToken, expiresAt };
  }

  async function getSessionByToken(rawToken) {
    if (!rawToken) return null;
    const tokenHash = await sha256Hex(rawToken);
    const row = await db
      .prepare(
        `SELECT s.user_id AS userId, s.household_id AS householdId, s.role, s.expires_at AS expiresAt,
                u.household_id AS homeHouseholdId, u.role AS homeRole,
                u.name, u.email, u.member_id AS memberId, u.avatar,
                h.name AS householdName, h.plan_tier AS planTier, h.plan_status AS planStatus,
                h.billing_cycle AS billingCycle, h.trial_ends_at AS trialEndsAt, h.plan_expires_at AS planExpiresAt
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         JOIN households h ON h.id = s.household_id
         WHERE s.token_hash = ?`
      )
      .bind(tokenHash)
      .first();
    if (!row) return null;
    if (Date.parse(row.expiresAt) < Date.now()) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
      return null;
    }
    return row;
  }

  async function deleteSessionByToken(rawToken) {
    if (!rawToken) return;
    const tokenHash = await sha256Hex(rawToken);
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }

  async function getInviteByCode(code) {
    if (!code) return null;
    const inv = await db
      .prepare(
        `SELECT i.code, i.household_id AS householdId, i.role, i.invited_email AS invitedEmail,
                i.created_by_user_id AS createdByUserId,
                i.expires_at AS expiresAt, i.used_at AS usedAt, h.name AS householdName
         FROM invites i
         JOIN households h ON h.id = i.household_id
         WHERE i.code = ?`
      )
      .bind(String(code).trim())
      .first();
    if (!inv) return null;
    const expired = Date.parse(inv.expiresAt) < Date.now();
    return {
      ...inv,
      valid: !inv.usedAt && !expired,
      expired,
    };
  }

  async function createUser({
    name,
    email,
    password,
    role,
    memberId,
    avatar,
    householdName,
    planTier = 'free',
    inviteCode,
  }) {
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .bind(cleanEmail)
      .first();
    if (existing) return { exists: true };

    const now = nowIso();
    let targetHouseholdId = `hh-${Date.now()}-${randomHex(3)}`;
    let effectiveRole = ['admin', 'partner', 'dependent', 'advisor'].includes(role) ? role : 'admin';
    const effectivePlan = ['free', 'plus', 'advisor'].includes(planTier) ? planTier : 'free';

    const cleanName = String(name).trim();
    const userId = `usr-${Date.now()}-${randomHex(3)}`;
    const salt = randomHex(16);
    const hash = await hashUserPassword(password, salt);

    const statements = [];
    let usedInviteCode = null;
    let grantedByUserId = null;

    if (inviteCode && String(inviteCode).trim()) {
      const inv = await getInviteByCode(String(inviteCode).trim());
      if (!inv || !inv.valid) return { invalidInvite: true };
      if (inv.invitedEmail && inv.invitedEmail.toLowerCase() !== cleanEmail) {
        return { invalidInvite: true };
      }
      targetHouseholdId = inv.householdId;
      effectiveRole = inv.role;
      usedInviteCode = inv.code;
      grantedByUserId = inv.createdByUserId ?? null;
    } else {
      const cleanHhName = String(householdName || '').trim() || `${cleanName}'s Household`;
      const trialEnds =
        effectivePlan === 'plus'
          ? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
          : null;
      const status = effectivePlan === 'plus' ? 'trialing' : 'active';
      statements.push(
        db
          .prepare(
            `INSERT INTO households (id, name, plan_tier, plan_status, billing_cycle, trial_ends_at, created_at)
             VALUES (?, ?, ?, ?, 'yearly', ?, ?)`
          )
          .bind(targetHouseholdId, cleanHhName, effectivePlan, status, trialEnds, now)
      );
    }

    if (usedInviteCode) {
      // Mark invite consumed conditionally BEFORE inserting user in the same batch;
      // if another concurrent request consumed it, detect via changes === 0 and clean up cleanly.
      const invUpdate = await db
        .prepare('UPDATE invites SET used_by_user_id = ?, used_at = ? WHERE code = ? AND used_at IS NULL')
        .bind(userId, now, usedInviteCode)
        .run();
      if (!invUpdate?.meta?.changes) {
        return { invalidInvite: true };
      }
    }

    statements.push(
      db
        .prepare(
          `INSERT INTO users (id, household_id, email, name, role, member_id, avatar, password_hash, password_salt, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(userId, targetHouseholdId, cleanEmail, cleanName, effectiveRole, memberId, avatar, hash, salt, now)
    );

    if (effectiveRole === 'advisor') {
      statements.push(
        db
          .prepare(
            `INSERT INTO advisor_grants (
              id, household_id, advisor_user_id, advisor_email, advisor_name, granted_by_user_id,
              status, granted_at, revoked_at, revoked_by_user_id
            ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL, NULL)
            ON CONFLICT(household_id, advisor_user_id) DO UPDATE SET
              status = 'active', granted_at = excluded.granted_at, revoked_at = NULL, revoked_by_user_id = NULL`
          )
          .bind(
            `adv-${Date.now()}-${randomHex(3)}`,
            targetHouseholdId,
            userId,
            cleanEmail,
            cleanName,
            grantedByUserId ?? userId,
            now
          )
      );
    }

    try {
      await db.batch(statements);
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('unique') && msg.includes('email')) {
        if (usedInviteCode) {
          await db
            .prepare('UPDATE invites SET used_by_user_id = NULL, used_at = NULL WHERE code = ? AND used_by_user_id = ?')
            .bind(usedInviteCode, userId)
            .run();
        }
        return { exists: true };
      }
      throw err;
    }

    const hh = await getHousehold(targetHouseholdId);
    const { token } = await createSession({
      userId,
      householdId: targetHouseholdId,
      role: effectiveRole,
    });

    return {
      exists: false,
      session: buildSessionPayload(
        {
          userId,
          householdId: targetHouseholdId,
          householdName: hh?.name ?? householdName ?? 'Household',
          name: cleanName,
          email: cleanEmail,
          role: effectiveRole,
          memberId,
          avatar,
          planTier: hh?.planTier ?? effectivePlan,
          planStatus: hh?.planStatus ?? 'active',
          trialEndsAt: hh?.trialEndsAt,
          planExpiresAt: hh?.planExpiresAt,
        },
        token
      ),
    };
  }

  async function verifyUserLogin(email, password) {
    const row = await db
      .prepare(
        `SELECT id, household_id AS householdId, email, name, role, member_id AS memberId, avatar,
                password_hash AS passwordHash, password_salt AS passwordSalt
         FROM users WHERE lower(email) = ?`
      )
      .bind(String(email).trim().toLowerCase())
      .first();
    if (!row || !row.passwordHash || !row.passwordSalt) {
      // Timing-safe dummy verification to equalize response latency for unknown / OAuth-only accounts
      await verifyPasswordAdaptive(
        String(password || 'dummy-password'),
        '0123456789abcdef0123456789abcdef',
        'pbkdf2$100000$0000000000000000000000000000000000000000000000000000000000000000'
      ).catch(() => {});
      return null;
    }

    const check = await verifyPasswordAdaptive(password, row.passwordSalt, row.passwordHash);
    if (!check.valid) return null;
    if (check.needsUpgrade) {
      const nextSalt = randomHex(16);
      const nextHash = await hashPasswordAdaptive(password, nextSalt);
      await db
        .prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
        .bind(nextHash, nextSalt, row.id)
        .run();
    }

    const hh = await getHousehold(row.householdId);
    const { token } = await createSession({
      userId: row.id,
      householdId: row.householdId,
      role: row.role,
    });

    return buildSessionPayload(
      {
        userId: row.id,
        householdId: row.householdId,
        householdName: hh?.name ?? 'Household',
        name: row.name,
        email: row.email,
        role: row.role,
        memberId: row.memberId,
        avatar: row.avatar,
        planTier: hh?.planTier ?? 'free',
        planStatus: hh?.planStatus ?? 'active',
        trialEndsAt: hh?.trialEndsAt,
        planExpiresAt: hh?.planExpiresAt,
      },
      token
    );
  }

  async function rotateUserPassword(userId, currentPassword, nextPassword) {
    const row = await db
      .prepare(
        `SELECT id, password_hash AS passwordHash, password_salt AS passwordSalt
         FROM users WHERE id = ?`
      )
      .bind(userId)
      .first();
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    if (!row.passwordHash || !row.passwordSalt) {
      return { ok: false, error: 'OAUTH_ACCOUNT_NO_PASSWORD' };
    }

    const check = await verifyPasswordAdaptive(currentPassword, row.passwordSalt, row.passwordHash);
    if (!check.valid) {
      return { ok: false, error: 'INVALID_CURRENT_PASSWORD' };
    }

    const salt = randomHex(16);
    const hash = await hashUserPassword(nextPassword, salt);
    await db.batch([
      db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').bind(hash, salt, userId),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    ]);
    return { ok: true };
  }

  async function createPasswordResetToken(email, ttlMinutes = 30) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return null;
    const user = await db
      .prepare('SELECT id, name, email FROM users WHERE lower(email) = ?')
      .bind(cleanEmail)
      .first();
    if (!user) return null;

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60000).toISOString();
    await db
      .prepare(
        `INSERT INTO password_resets (token_hash, user_id, email, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(tokenHash, user.id, user.email, expiresAt, now.toISOString())
      .run();

    return {
      token: rawToken,
      email: user.email,
      name: user.name,
      expiresAt,
    };
  }

  async function consumePasswordResetToken({ token, newPassword }) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) return { ok: false, error: 'INVALID_OR_EXPIRED_RESET_TOKEN' };
    const tokenHash = await sha256Hex(cleanToken);
    const row = await db
      .prepare(
        `SELECT token_hash AS tokenHash, user_id AS userId, expires_at AS expiresAt, used_at AS usedAt
         FROM password_resets WHERE token_hash = ?`
      )
      .bind(tokenHash)
      .first();
    if (!row || row.usedAt || Date.parse(row.expiresAt) < Date.now()) {
      return { ok: false, error: 'INVALID_OR_EXPIRED_RESET_TOKEN' };
    }

    const now = nowIso();
    const claim = await db
      .prepare(
        'UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL'
      )
      .bind(now, tokenHash)
      .run();
    if (!claim?.meta?.changes) {
      return { ok: false, error: 'INVALID_OR_EXPIRED_RESET_TOKEN' };
    }

    const salt = randomHex(16);
    const hash = await hashUserPassword(newPassword, salt);
    await db.batch([
      db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').bind(hash, salt, row.userId),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.userId),
    ]);
    return { ok: true };
  }

  async function saveFeedback({ householdId, userId, userEmail, userName, category, message, pageView }) {
    const id = `fb-${Date.now()}-${randomHex(3)}`;
    const now = nowIso();
    await db
      .prepare(
        `INSERT INTO feedback_messages (id, household_id, user_id, user_email, user_name, category, message, page_view, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
      )
      .bind(
        id,
        householdId ?? null,
        userId ?? null,
        userEmail ?? null,
        userName ?? null,
        String(category || 'general').slice(0, 40),
        String(message || '').trim().slice(0, 4000),
        pageView ?? null,
        now
      )
      .run();
    return { id, createdAt: now };
  }

  async function listFeedback(householdId) {
    if (!householdId) return [];
    const res = await db
      .prepare(
        `SELECT id, category, message, page_view AS pageView, status, created_at AS createdAt
         FROM feedback_messages WHERE household_id = ? ORDER BY created_at DESC LIMIT 20`
      )
      .bind(householdId)
      .all();
    return res.results ?? [];
  }

  async function updateHouseholdBilling(householdId, patch) {
    const cur = await getHousehold(householdId);
    if (!cur) return null;
    const nextTier = patch.planTier ?? cur.planTier;
    const nextStatus = patch.planStatus ?? cur.planStatus;
    const nextCycle = patch.billingCycle ?? cur.billingCycle ?? 'yearly';
    const nextTrialEnds = patch.trialEndsAt !== undefined ? patch.trialEndsAt : cur.trialEndsAt;
    const nextPlanExpires =
      patch.planExpiresAt !== undefined ? patch.planExpiresAt : cur.planExpiresAt;
    const nextProvider =
      patch.billingProvider !== undefined ? patch.billingProvider : cur.billingProvider;

    await db
      .prepare(
        `UPDATE households
         SET plan_tier = ?, plan_status = ?, billing_cycle = ?,
             trial_ends_at = ?, plan_expires_at = ?, billing_provider = ?
         WHERE id = ?`
      )
      .bind(nextTier, nextStatus, nextCycle, nextTrialEnds, nextPlanExpires, nextProvider, householdId)
      .run();

    return getHousehold(householdId);
  }

  async function recordInvoice(invoice) {
    const id = invoice.id ?? `inv-${Date.now()}-${randomHex(3)}`;
    await db
      .prepare(
        `INSERT INTO billing_invoices (
          id, household_id, provider, provider_payment_id, provider_order_id,
          plan_tier, billing_cycle, currency, amount_minor, gst_number, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider_payment_id) DO NOTHING`
      )
      .bind(
        id,
        invoice.householdId,
        invoice.provider,
        invoice.providerPaymentId ?? null,
        invoice.providerOrderId ?? null,
        invoice.planTier,
        invoice.billingCycle,
        invoice.currency,
        Number(invoice.amountMinor),
        invoice.gstNumber ?? null,
        invoice.status ?? 'paid',
        invoice.createdAt ?? nowIso()
      )
      .run();
    return id;
  }

  async function recordInvoiceOutcome(invoice) {
    const id = invoice.id ?? `inv-${Date.now()}-${randomHex(3)}`;
    const paymentKey =
      invoice.providerPaymentId ??
      (invoice.providerOrderId ? `pay_ref_${invoice.providerOrderId}` : null);
    await db
      .prepare(
        `INSERT INTO billing_invoices (
          id, household_id, provider, provider_payment_id, provider_order_id,
          plan_tier, billing_cycle, currency, amount_minor, gst_number, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider_payment_id) DO UPDATE SET
          status = excluded.status`
      )
      .bind(
        id,
        invoice.householdId,
        invoice.provider,
        paymentKey,
        invoice.providerOrderId ?? null,
        invoice.planTier,
        invoice.billingCycle,
        invoice.currency,
        Number(invoice.amountMinor),
        invoice.gstNumber ?? null,
        invoice.status ?? 'pending',
        invoice.createdAt ?? nowIso()
      )
      .run();
    return id;
  }

  async function refundHouseholdPayment(householdId, invoiceId = null, options = {}) {
    if (!householdId) return { ok: false, error: 'NO_REFUNDABLE_PAYMENT' };
    const {
      maxWindowDays = 7,
      skipWindowCheck = false,
      targetStatus = 'refunded',
      dryRun = false,
    } = options || {};

    const target = invoiceId
      ? await db
          .prepare(
            `SELECT id, status, provider, provider_payment_id AS providerPaymentId,
                    provider_order_id AS providerOrderId, amount_minor AS amountMinor,
                    currency, created_at AS createdAt
             FROM billing_invoices WHERE id = ? AND household_id = ? LIMIT 1`
          )
          .bind(String(invoiceId), householdId)
          .first()
      : await db
          .prepare(
            `SELECT id, status, provider, provider_payment_id AS providerPaymentId,
                    provider_order_id AS providerOrderId, amount_minor AS amountMinor,
                    currency, created_at AS createdAt
             FROM billing_invoices
             WHERE household_id = ? AND status IN ('paid', 'sandbox_paid', 'refund_pending')
             ORDER BY created_at DESC LIMIT 1`
          )
          .bind(householdId)
          .first();

    if (!target) {
      const prevRefunded = await db
        .prepare(
          `SELECT id FROM billing_invoices
           WHERE household_id = ? AND status = 'refunded'
           ORDER BY created_at DESC LIMIT 1`
        )
        .bind(householdId)
        .first();
      if (prevRefunded) {
        const hh = dryRun
          ? await getHousehold(householdId)
          : await updateHouseholdBilling(householdId, {
              planTier: 'free',
              planStatus: 'refunded',
              planExpiresAt: null,
            });
        return { ok: true, alreadyRefunded: true, refundedInvoiceId: prevRefunded.id, household: hh };
      }
      return { ok: false, error: 'NO_REFUNDABLE_PAYMENT' };
    }

    if (target.status === 'refunded') {
      const hh = dryRun
        ? await getHousehold(householdId)
        : await updateHouseholdBilling(householdId, {
            planTier: 'free',
            planStatus: 'refunded',
            planExpiresAt: null,
          });
      return { ok: true, alreadyRefunded: true, refundedInvoiceId: target.id, household: hh };
    }

    if (target.status === 'refund_pending' && targetStatus !== 'refunded') {
      return {
        ok: true,
        alreadyRefunded: true,
        refundedInvoiceId: target.id,
        household: await getHousehold(householdId),
        invoice: target,
      };
    }

    if (
      target.status !== 'paid' &&
      target.status !== 'sandbox_paid' &&
      !(target.status === 'refund_pending' && targetStatus === 'refunded')
    ) {
      return { ok: false, error: 'PAYMENT_NOT_REFUNDABLE' };
    }

    if (!skipWindowCheck && target.createdAt) {
      const createdMs = Date.parse(target.createdAt);
      if (Number.isFinite(createdMs) && Date.now() - createdMs > maxWindowDays * 86400000) {
        return { ok: false, error: 'REFUND_WINDOW_EXPIRED' };
      }
    }

    if (dryRun) {
      return {
        ok: true,
        alreadyRefunded: false,
        refundedInvoiceId: target.id,
        invoice: target,
        household: await getHousehold(householdId),
      };
    }

    const nextStatus = targetStatus === 'refund_pending' ? 'refund_pending' : 'refunded';
    await db
      .prepare(`UPDATE billing_invoices SET status = ? WHERE id = ? AND household_id = ?`)
      .bind(nextStatus, target.id, householdId)
      .run();
    const household = await updateHouseholdBilling(householdId, {
      planTier: 'free',
      planStatus: 'refunded',
      planExpiresAt: null,
    });
    return {
      ok: true,
      alreadyRefunded: false,
      refundedInvoiceId: target.id,
      status: nextStatus,
      invoice: target,
      household,
    };
  }

  async function listInvoices(householdId) {
    const res = await db
      .prepare(
        `SELECT id, household_id AS householdId, provider, provider_payment_id AS providerPaymentId,
                provider_order_id AS providerOrderId, plan_tier AS planTier, billing_cycle AS billingCycle,
                currency, amount_minor AS amountMinor, gst_number AS gstNumber, status, created_at AS createdAt
         FROM billing_invoices WHERE household_id = ? ORDER BY created_at DESC LIMIT 50`
      )
      .bind(householdId)
      .all();
    return res.results ?? [];
  }

  async function savePendingOrder({
    orderId,
    householdId,
    provider,
    planTier,
    billingCycle,
    currency,
    amountMinor,
  }) {
    if (!orderId) return;
    await db
      .prepare(
        `INSERT INTO billing_orders (order_id, household_id, provider, plan_tier, billing_cycle, currency, amount_minor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(order_id) DO UPDATE SET
           household_id = excluded.household_id,
           plan_tier = excluded.plan_tier,
           billing_cycle = excluded.billing_cycle`
      )
      .bind(orderId, householdId, provider, planTier, billingCycle, currency, Number(amountMinor), nowIso())
      .run();
  }

  async function getPendingOrder(orderId) {
    if (!orderId) return null;
    return (
      (await db
        .prepare(
          `SELECT order_id AS orderId, household_id AS householdId, provider,
                  plan_tier AS planTier, billing_cycle AS billingCycle,
                  currency, amount_minor AS amountMinor
           FROM billing_orders WHERE order_id = ?`
        )
        .bind(orderId)
        .first()) ?? null
    );
  }

  async function createInvite({ householdId, role, invitedEmail, createdByUserId, ttlHours = 72 }) {
    const validRole = ['partner', 'dependent', 'advisor'].includes(role) ? role : 'partner';
    const code = randomHex(6);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlHours * 3600000).toISOString();
    const cleanInvited = invitedEmail ? String(invitedEmail).trim().toLowerCase() : null;

    await db
      .prepare(
        `INSERT INTO invites (code, household_id, role, invited_email, created_by_user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(code, householdId, validRole, cleanInvited, createdByUserId, expiresAt, now.toISOString())
      .run();

    return {
      code,
      householdId,
      role: validRole,
      invitedEmail: cleanInvited,
      expiresAt,
    };
  }

  async function listInvites(householdId) {
    const res = await db
      .prepare(
        `SELECT code, role, invited_email AS invitedEmail, expires_at AS expiresAt,
                used_at AS usedAt, created_at AS createdAt
         FROM invites WHERE household_id = ? ORDER BY created_at DESC LIMIT 25`
      )
      .bind(householdId)
      .all();
    return res.results ?? [];
  }

  async function deleteHouseholdCascade(householdId) {
    if (!householdId || householdId === 'default') return false;
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE household_id = ?').bind(householdId),
      db
        .prepare(
          'DELETE FROM password_resets WHERE email IN (SELECT email FROM users WHERE household_id = ?)'
        )
        .bind(householdId),
      db.prepare('DELETE FROM invites WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM receipts WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM activity_log WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM billing_invoices WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM billing_orders WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM feedback_messages WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM advisor_grants WHERE household_id = ?').bind(householdId),
      db
        .prepare(
          'DELETE FROM support_audit_log WHERE case_id IN (SELECT id FROM support_cases WHERE household_id = ?)'
        )
        .bind(householdId),
      db.prepare('DELETE FROM support_cases WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_transactions WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_accounts WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_categories WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_budgets WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_goals WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM ledger_entities WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM household_meta WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM household_state WHERE id = ?').bind(householdId),
      db.prepare('DELETE FROM users WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM households WHERE id = ?').bind(householdId),
    ]);
    return true;
  }

  async function getMetaRow(hhId) {
    return (
      (await db
        .prepare(
          `SELECT household_id AS householdId, version, revision,
                  settings_json AS settingsJson, emergency_json AS emergencyJson, extra_json AS extraJson,
                  updated_at AS updatedAt, updated_by_member_id AS updatedByMemberId, updated_by_name AS updatedByName,
                  settings_json, emergency_json, updated_at
           FROM household_meta WHERE household_id = ?`
        )
        .bind(hhId)
        .first()) ?? null
    );
  }

  function buildAccountUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_accounts (
           household_id, id, sort_index, name, type, owner_id, currency,
           initial_balance_minor, credit_limit_minor, is_archived, data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, id) DO UPDATE SET
           sort_index = excluded.sort_index,
           name = excluded.name,
           type = excluded.type,
           owner_id = excluded.owner_id,
           currency = excluded.currency,
           initial_balance_minor = excluded.initial_balance_minor,
           credit_limit_minor = excluded.credit_limit_minor,
           is_archived = excluded.is_archived,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(
        hhId,
        r.id,
        r.sortIndex,
        r.name,
        r.type,
        r.ownerId,
        r.currency,
        r.initialBalanceMinor,
        r.creditLimitMinor,
        r.isArchived,
        r.dataJson,
        revision,
        now,
        null
      );
  }

  function buildCategoryUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_categories (
           household_id, id, sort_index, name, type, icon, color, bucket,
           budget_limit_minor, rollover, data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, id) DO UPDATE SET
           sort_index = excluded.sort_index,
           name = excluded.name,
           type = excluded.type,
           icon = excluded.icon,
           color = excluded.color,
           bucket = excluded.bucket,
           budget_limit_minor = excluded.budget_limit_minor,
           rollover = excluded.rollover,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(
        hhId,
        r.id,
        r.sortIndex,
        r.name,
        r.type,
        r.icon,
        r.color,
        r.bucket,
        r.budgetLimitMinor,
        r.rollover,
        r.dataJson,
        revision,
        now,
        null
      );
  }

  function buildBudgetUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_budgets (
           household_id, category_id, bucket, limit_minor, rollover, period,
           data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, category_id) DO UPDATE SET
           bucket = excluded.bucket,
           limit_minor = excluded.limit_minor,
           rollover = excluded.rollover,
           period = excluded.period,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(
        hhId,
        r.categoryId,
        r.bucket,
        r.limitMinor,
        r.rollover,
        r.period,
        r.dataJson,
        revision,
        now,
        null
      );
  }

  function buildGoalUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_goals (
           household_id, id, sort_index, name, target_minor, current_minor,
           target_date, category, linked_account_id, owner_id, priority,
           data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, id) DO UPDATE SET
           sort_index = excluded.sort_index,
           name = excluded.name,
           target_minor = excluded.target_minor,
           current_minor = excluded.current_minor,
           target_date = excluded.target_date,
           category = excluded.category,
           linked_account_id = excluded.linked_account_id,
           owner_id = excluded.owner_id,
           priority = excluded.priority,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(
        hhId,
        r.id,
        r.sortIndex,
        r.name,
        r.targetMinor,
        r.currentMinor,
        r.targetDate,
        r.category,
        r.linkedAccountId,
        r.ownerId,
        r.priority,
        r.dataJson,
        revision,
        now,
        null
      );
  }

  function buildTxUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_transactions (
           household_id, id, sort_index, date, type, amount_minor, base_amount_minor,
           currency, merchant, category_id, account_id, to_account_id, member_id,
           status, note, tags_text, created_at, data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, id) DO UPDATE SET
           sort_index = excluded.sort_index,
           date = excluded.date,
           type = excluded.type,
           amount_minor = excluded.amount_minor,
           base_amount_minor = excluded.base_amount_minor,
           currency = excluded.currency,
           merchant = excluded.merchant,
           category_id = excluded.category_id,
           account_id = excluded.account_id,
           to_account_id = excluded.to_account_id,
           member_id = excluded.member_id,
           status = excluded.status,
           note = excluded.note,
           tags_text = excluded.tags_text,
           created_at = excluded.created_at,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(
        hhId,
        r.id,
        r.sortIndex,
        r.date,
        r.type,
        r.amountMinor,
        r.baseAmountMinor,
        r.currency,
        r.merchant,
        r.categoryId,
        r.accountId,
        r.toAccountId,
        r.memberId,
        r.status,
        r.note,
        r.tagsText,
        r.createdAt,
        r.dataJson,
        revision,
        now,
        null
      );
  }

  function buildEntityUpsertStmt(hhId, r, revision, now) {
    return db
      .prepare(
        `INSERT INTO ledger_entities (
           household_id, entity_kind, id, sort_index, owner_id, data_json, revision, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id, entity_kind, id) DO UPDATE SET
           sort_index = excluded.sort_index,
           owner_id = excluded.owner_id,
           data_json = excluded.data_json,
           revision = excluded.revision,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at`
      )
      .bind(hhId, r.entityKind, r.id, r.sortIndex, r.ownerId, r.dataJson, revision, now, null);
  }

  function buildCasGuardStatements(hhId, hasExistingMeta, expectedRevision) {
    const guardStmt = !hasExistingMeta
      ? db
          .prepare(
            `INSERT INTO sync_cas_guard (ok)
             SELECT CASE WHEN NOT EXISTS (
               SELECT 1 FROM household_meta WHERE household_id = ?
             ) THEN 1 ELSE 0 END`
          )
          .bind(hhId)
      : db
          .prepare(
            `INSERT INTO sync_cas_guard (ok)
             SELECT CASE WHEN EXISTS (
               SELECT 1 FROM household_meta WHERE household_id = ? AND revision = ?
             ) THEN 1 ELSE 0 END`
          )
          .bind(hhId, expectedRevision);
    return [guardStmt, db.prepare('DELETE FROM sync_cas_guard')];
  }

  function isCasConstraintError(err) {
    const msg = String(err?.message || '').toLowerCase();
    return (
      msg.includes('constraint') &&
      (msg.includes('sync_cas_guard') || msg.includes('ok = 1') || msg.includes('check'))
    );
  }

  async function buildDiffNormalizedStatementsD1(hhId, normalized, revision, now) {
    const { accounts, categories, budgets, goals, transactions, entities } = normalized;
    const statements = [];

    // Fetch existing active rows in one single batch so unchanged rows are NEVER rewritten
    const [accRes, catRes, budRes, goalRes, txRes, entRes] = await db.batch([
      db
        .prepare(
          'SELECT id, sort_index AS sortIndex, data_json AS dataJson FROM ledger_accounts WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT id, sort_index AS sortIndex, data_json AS dataJson FROM ledger_categories WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT category_id AS id, limit_minor AS limitMinor, rollover, data_json AS dataJson FROM ledger_budgets WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT id, sort_index AS sortIndex, data_json AS dataJson FROM ledger_goals WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT id, sort_index AS sortIndex, data_json AS dataJson FROM ledger_transactions WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT entity_kind AS entityKind, id, sort_index AS sortIndex, data_json AS dataJson FROM ledger_entities WHERE household_id = ? AND deleted_at IS NULL'
        )
        .bind(hhId),
    ]);

    const diffSimpleTable = (existingRows, incomingRows, table, idCol, buildUpsert) => {
      const existingById = new Map();
      for (const r of existingRows ?? []) {
        existingById.set(String(r.id), r);
      }
      const keepIds = new Set();
      for (const r of incomingRows) {
        const key = String(idCol === 'category_id' ? r.categoryId : r.id);
        keepIds.add(key);
        const prev = existingById.get(key);
        const unchanged =
          prev &&
          prev.dataJson === r.dataJson &&
          (idCol === 'category_id'
            ? Number(prev.limitMinor ?? -1) === Number(r.limitMinor ?? -1) &&
              Number(prev.rollover ?? 0) === Number(r.rollover ?? 0)
            : Number(prev.sortIndex ?? -1) === Number(r.sortIndex ?? -1));
        if (!unchanged) {
          statements.push(buildUpsert(hhId, r, revision, now));
        }
      }
      for (const prevId of existingById.keys()) {
        if (!keepIds.has(prevId)) {
          statements.push(
            db
              .prepare(
                `UPDATE ${table} SET deleted_at = ?, revision = ?, updated_at = ? WHERE household_id = ? AND ${idCol} = ?`
              )
              .bind(now, revision, now, hhId, prevId)
          );
        }
      }
    };

    diffSimpleTable(accRes?.results, accounts, 'ledger_accounts', 'id', buildAccountUpsertStmt);
    diffSimpleTable(catRes?.results, categories, 'ledger_categories', 'id', buildCategoryUpsertStmt);
    diffSimpleTable(budRes?.results, budgets, 'ledger_budgets', 'category_id', buildBudgetUpsertStmt);
    diffSimpleTable(goalRes?.results, goals, 'ledger_goals', 'id', buildGoalUpsertStmt);
    diffSimpleTable(txRes?.results, transactions, 'ledger_transactions', 'id', buildTxUpsertStmt);

    // Diff ledger_entities keyed by (entity_kind, id)
    const existingEntities = new Map();
    for (const r of entRes?.results ?? []) {
      existingEntities.set(`${r.entityKind}::${r.id}`, r);
    }
    const keepEntityKeys = new Set();
    for (const r of entities) {
      const key = `${r.entityKind}::${r.id}`;
      keepEntityKeys.add(key);
      const prev = existingEntities.get(key);
      const unchanged =
        prev &&
        prev.dataJson === r.dataJson &&
        Number(prev.sortIndex ?? -1) === Number(r.sortIndex ?? -1);
      if (!unchanged) {
        statements.push(buildEntityUpsertStmt(hhId, r, revision, now));
      }
    }
    for (const [key, prev] of existingEntities.entries()) {
      if (!keepEntityKeys.has(key)) {
        statements.push(
          db
            .prepare(
              'UPDATE ledger_entities SET deleted_at = ?, revision = ?, updated_at = ? WHERE household_id = ? AND entity_kind = ? AND id = ?'
            )
            .bind(now, revision, now, hhId, prev.entityKind, prev.id)
        );
      }
    }

    return statements;
  }

  async function writeNormalizedRowsD1(hhId, normalized, revision, now, includeMetaUpsert = false, actor = null) {
    const { meta } = normalized;
    const rowStatements = await buildDiffNormalizedStatementsD1(hhId, normalized, revision, now);
    const metaStatements = includeMetaUpsert
      ? [
          db
            .prepare(
              `INSERT INTO household_meta (
                 household_id, version, revision, settings_json, emergency_json, extra_json,
                 updated_at, updated_by_member_id, updated_by_name
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(household_id) DO UPDATE SET
                 version = excluded.version,
                 revision = excluded.revision,
                 settings_json = excluded.settings_json,
                 emergency_json = excluded.emergency_json,
                 extra_json = excluded.extra_json,
                 updated_at = excluded.updated_at,
                 updated_by_member_id = excluded.updated_by_member_id,
                 updated_by_name = excluded.updated_by_name`
            )
            .bind(
              hhId,
              meta.version,
              revision,
              meta.settingsJson,
              meta.emergencyJson,
              meta.extraJson,
              now,
              actor?.memberId ?? null,
              actor?.memberName ?? null
            ),
        ]
      : [];

    // Write rows FIRST, flip household_meta LAST (or together in one single atomic batch when <= 200 statements)
    const combined = [...rowStatements, ...metaStatements];
    if (combined.length <= MAX_ATOMIC_BATCH_STATEMENTS) {
      if (combined.length > 0) await db.batch(combined);
      return;
    }
    await runBatchChunked(db, rowStatements, MAX_ATOMIC_BATCH_STATEMENTS);
    if (metaStatements.length > 0) {
      await db.batch(metaStatements);
    }
  }

  async function ensureHouseholdNormalized(hhId) {
    const meta = await getMetaRow(hhId);
    const legacy = await db
      .prepare(
        'SELECT revision, state_json, updated_at, updated_by_member_id, updated_by_name FROM household_state WHERE id = ?'
      )
      .bind(hhId)
      .first();
    if (!legacy) return meta ?? null;
    if (meta && Number(meta.revision) >= Number(legacy.revision)) {
      return meta;
    }
    const parsed = JSON.parse(legacy.state_json);
    const rev = Number(legacy.revision || 1);
    const ts = legacy.updated_at || nowIso();
    const normalized = normalizeStateToRows(parsed, rev, ts);
    if (!normalized) return meta ?? null;
    await writeNormalizedRowsD1(hhId, normalized, rev, ts, true, {
      memberId: legacy.updated_by_member_id,
      memberName: legacy.updated_by_name,
    });
    return await getMetaRow(hhId);
  }

  async function getHouseholdRevisionMeta(householdId = 'default') {
    const hhId = householdId || 'default';
    const meta = await ensureHouseholdNormalized(hhId);
    if (!meta) {
      return { revision: 0, updatedAt: null, updatedBy: null };
    }
    return {
      revision: Number(meta.revision),
      updatedAt: meta.updatedAt,
      updatedBy: meta.updatedByMemberId
        ? { memberId: meta.updatedByMemberId, memberName: meta.updatedByName }
        : null,
    };
  }

  async function getSnapshot(householdId = 'default') {
    const hhId = householdId || 'default';
    const meta = await ensureHouseholdNormalized(hhId);
    const activity = await listActivity(hhId);
    const hh = await getHousehold(hhId);
    if (!meta) {
      return {
        revision: 0,
        state: null,
        updatedAt: null,
        updatedBy: null,
        activity,
        household: hh,
      };
    }

    const [accRes, catRes, budRes, goalRes, txRes, entRes] = await db.batch([
      db
        .prepare(
          'SELECT * FROM ledger_accounts WHERE household_id = ? AND deleted_at IS NULL ORDER BY sort_index ASC, id ASC'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT * FROM ledger_categories WHERE household_id = ? AND deleted_at IS NULL ORDER BY sort_index ASC, id ASC'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT * FROM ledger_budgets WHERE household_id = ? AND deleted_at IS NULL ORDER BY category_id ASC'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT * FROM ledger_goals WHERE household_id = ? AND deleted_at IS NULL ORDER BY sort_index ASC, id ASC'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT * FROM ledger_transactions WHERE household_id = ? AND deleted_at IS NULL ORDER BY sort_index ASC, id ASC'
        )
        .bind(hhId),
      db
        .prepare(
          'SELECT * FROM ledger_entities WHERE household_id = ? AND deleted_at IS NULL ORDER BY entity_kind ASC, sort_index ASC, id ASC'
        )
        .bind(hhId),
    ]);

    const parsedState = assembleStateFromRows({
      meta,
      accounts: accRes?.results ?? [],
      categories: catRes?.results ?? [],
      budgets: budRes?.results ?? [],
      goals: goalRes?.results ?? [],
      transactions: txRes?.results ?? [],
      entities: entRes?.results ?? [],
      household: hh,
    });

    return {
      revision: Number(meta.revision),
      state: parsedState,
      updatedAt: meta.updatedAt,
      updatedBy: meta.updatedByMemberId
        ? { memberId: meta.updatedByMemberId, memberName: meta.updatedByName }
        : null,
      activity,
      household: hh,
    };
  }

  async function updateSnapshot({
    householdId = 'default',
    baseRevision,
    state,
    actor,
    auditEntry,
    force = false,
  }) {
    const hhId = householdId || 'default';
    const now = nowIso();
    const cleanState = stripInlineReceipts(state);

    await db
      .prepare(
        `INSERT INTO households (id, name, plan_tier, plan_status, created_at)
         VALUES (?, ?, 'free', 'active', ?)
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(hhId, cleanState?.settings?.householdName || 'Household', now)
      .run();

    const hh = await getHousehold(hhId);
    if (hh && cleanState?.settings) {
      cleanState.settings.planTier = hh.planTier;
      cleanState.settings.trialEndsAt = hh.trialEndsAt ?? undefined;
    }

    const currentMeta = await ensureHouseholdNormalized(hhId);
    const currentRevision = currentMeta ? Number(currentMeta.revision) : 0;

    if (!force && currentRevision > 0 && baseRevision !== currentRevision) {
      const latestSnap = await getSnapshot(hhId);
      return {
        conflict: true,
        snapshot: {
          revision: latestSnap.revision,
          state: latestSnap.state,
          updatedAt: latestSnap.updatedAt,
          activity: latestSnap.activity,
        },
      };
    }

    const nextRevision = currentRevision + 1;
    const normalized = normalizeStateToRows(cleanState, nextRevision, now);
    const { meta } = normalized;

    const rowStatements = await buildDiffNormalizedStatementsD1(hhId, normalized, nextRevision, now);

    const metaStmt = force
      ? db
          .prepare(
            `INSERT INTO household_meta (
               household_id, version, revision, settings_json, emergency_json, extra_json,
               updated_at, updated_by_member_id, updated_by_name
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(household_id) DO UPDATE SET
               version = excluded.version,
               revision = excluded.revision,
               settings_json = excluded.settings_json,
               emergency_json = excluded.emergency_json,
               extra_json = excluded.extra_json,
               updated_at = excluded.updated_at,
               updated_by_member_id = excluded.updated_by_member_id,
               updated_by_name = excluded.updated_by_name`
          )
          .bind(
            hhId,
            meta.version,
            nextRevision,
            meta.settingsJson,
            meta.emergencyJson,
            meta.extraJson,
            now,
            actor?.memberId ?? null,
            actor?.memberName ?? null
          )
      : !currentMeta
        ? db
            .prepare(
              `INSERT INTO household_meta (
                 household_id, version, revision, settings_json, emergency_json, extra_json,
                 updated_at, updated_by_member_id, updated_by_name
               )
               VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              hhId,
              meta.version,
              meta.settingsJson,
              meta.emergencyJson,
              meta.extraJson,
              now,
              actor?.memberId ?? null,
              actor?.memberName ?? null
            )
        : db
            .prepare(
              `UPDATE household_meta
               SET version = ?, revision = ?, settings_json = ?, emergency_json = ?, extra_json = ?,
                   updated_at = ?, updated_by_member_id = ?, updated_by_name = ?
               WHERE household_id = ? AND revision = ?`
            )
            .bind(
              meta.version,
              nextRevision,
              meta.settingsJson,
              meta.emergencyJson,
              meta.extraJson,
              now,
              actor?.memberId ?? null,
              actor?.memberName ?? null,
              hhId,
              currentRevision
            );

    const auditStatements =
      auditEntry && auditEntry.summary
        ? [
            db
              .prepare(
                `INSERT INTO activity_log (id, household_id, member_id, member_name, member_avatar, action, summary, entity_type, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .bind(
                `act-${Date.now()}-${randomHex(3)}`,
                hhId,
                actor?.memberId ?? 'm-shared',
                actor?.memberName ?? 'Household',
                actor?.memberAvatar ?? '🏡',
                auditEntry.action ?? 'update',
                auditEntry.summary,
                auditEntry.entityType ?? 'sync',
                now
              ),
            db
              .prepare(
                `DELETE FROM activity_log
                 WHERE household_id = ? AND id NOT IN (
                   SELECT id FROM activity_log WHERE household_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 250
                 )`
              )
              .bind(hhId, hhId),
          ]
        : [];

    const casGuard = force ? [] : buildCasGuardStatements(hhId, Boolean(currentMeta), currentRevision);
    const singleAtomicBatch = [...casGuard, ...rowStatements, metaStmt, ...auditStatements];

    if (singleAtomicBatch.length <= MAX_ATOMIC_BATCH_STATEMENTS) {
      try {
        await db.batch(singleAtomicBatch);
      } catch (err) {
        if (!force && isCasConstraintError(err)) {
          const latestSnap = await getSnapshot(hhId);
          return {
            conflict: true,
            snapshot: {
              revision: latestSnap.revision,
              state: latestSnap.state,
              updatedAt: latestSnap.updatedAt,
              activity: latestSnap.activity,
            },
          };
        }
        throw err;
      }
    } else if (!force && currentRevision > 0) {
      // Never split a concurrent non-initial snapshot across multiple transactions; reject with 413 so client uses chunked delta sync
      throw Object.assign(new Error('SNAPSHOT_TOO_LARGE_FOR_ATOMIC_BATCH'), { statusCode: 413 });
    } else {
      // Initial seed or explicit force overwrite (>200 rows): stage rows FIRST and flip household_meta LAST with CAS guard
      await runBatchChunked(db, rowStatements, MAX_ATOMIC_BATCH_STATEMENTS);
      const finalCommitBatch = [...casGuard, metaStmt, ...auditStatements];
      try {
        await db.batch(finalCommitBatch);
      } catch (err) {
        if (!force && isCasConstraintError(err)) {
          const latestSnap = await getSnapshot(hhId);
          return {
            conflict: true,
            snapshot: {
              revision: latestSnap.revision,
              state: latestSnap.state,
              updatedAt: latestSnap.updatedAt,
              activity: latestSnap.activity,
            },
          };
        }
        throw err;
      }
    }

    return {
      conflict: false,
      revision: nextRevision,
      updatedAt: now,
      activity: await listActivity(hhId),
    };
  }

  async function queryChangesBetweenD1(hhId, sinceRev, maxRev = null) {
    const metaRow = await getMetaRow(hhId);
    const hh = await getHousehold(hhId);
    const currentRevision = metaRow ? Number(metaRow.revision) : 0;
    const revWhere = maxRev !== null ? 'revision > ? AND revision <= ?' : 'revision > ?';
    const revBinds = maxRev !== null ? [hhId, sinceRev, maxRev] : [hhId, sinceRev];

    const [accRes, catRes, budRes, goalRes, txRes, entRes] = await db.batch([
      db
        .prepare(
          `SELECT * FROM ledger_accounts WHERE household_id = ? AND ${revWhere} ORDER BY sort_index ASC, id ASC`
        )
        .bind(...revBinds),
      db
        .prepare(
          `SELECT * FROM ledger_categories WHERE household_id = ? AND ${revWhere} ORDER BY sort_index ASC, id ASC`
        )
        .bind(...revBinds),
      db
        .prepare(
          `SELECT * FROM ledger_budgets WHERE household_id = ? AND ${revWhere} ORDER BY category_id ASC`
        )
        .bind(...revBinds),
      db
        .prepare(
          `SELECT * FROM ledger_goals WHERE household_id = ? AND ${revWhere} ORDER BY sort_index ASC, id ASC`
        )
        .bind(...revBinds),
      db
        .prepare(
          `SELECT * FROM ledger_transactions WHERE household_id = ? AND ${revWhere} ORDER BY sort_index ASC, id ASC`
        )
        .bind(...revBinds),
      db
        .prepare(
          `SELECT * FROM ledger_entities WHERE household_id = ? AND ${revWhere} ORDER BY entity_kind ASC, sort_index ASC, id ASC`
        )
        .bind(...revBinds),
    ]);

    const effectiveMeta =
      maxRev !== null && metaRow && Number(metaRow.revision) > maxRev ? null : metaRow;

    return packChangesRows({
      sinceRevision: sinceRev,
      currentRevision,
      metaRow: effectiveMeta,
      household: hh,
      accountRows: accRes?.results ?? [],
      categoryRows: catRes?.results ?? [],
      budgetRows: budRes?.results ?? [],
      goalRows: goalRes?.results ?? [],
      transactionRows: txRes?.results ?? [],
      entityRows: entRes?.results ?? [],
    });
  }

  async function getChangesSince(householdId = 'default', sinceRevision = 0) {
    const hhId = householdId || 'default';
    await ensureHouseholdNormalized(hhId);
    const sinceRev = Math.max(0, Number(sinceRevision || 0));
    const packed = await queryChangesBetweenD1(hhId, sinceRev, null);
    return {
      ok: true,
      ...packed,
      activity: await listActivity(hhId),
    };
  }

  async function applyDeltaSync({
    householdId = 'default',
    baseRevision = 0,
    delta = {},
    strategy = 'lww',
    clientUpdatedAt,
    actor,
    auditEntry,
    force = false,
    role = 'admin',
    scopedMemberId = null,
  }) {
    const hhId = householdId || 'default';
    const now = nowIso();
    const effectiveClientTs = clientUpdatedAt || null;

    await db
      .prepare(
        `INSERT INTO households (id, name, plan_tier, plan_status, created_at)
         VALUES (?, ?, 'free', 'active', ?)
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(hhId, delta?.settings?.householdName || 'Household', now)
      .run();

    const baseRev = Math.max(0, Number(baseRevision || 0));
    const upserts = delta?.upserts ?? {};
    const deletes = delta?.deletes ?? {};

    const tableMap = {
      accounts: ['ledger_accounts', 'id'],
      categories: ['ledger_categories', 'id'],
      budgets: ['ledger_budgets', 'category_id'],
      goals: ['ledger_goals', 'id'],
      transactions: ['ledger_transactions', 'id'],
    };

    const prefetchExistingMap = async (col, ids, isEntityKind) => {
      const map = new Map();
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) return map;
      const chunkSize = 80;
      for (let i = 0; i < uniqueIds.length; i += chunkSize) {
        const slice = uniqueIds.slice(i, i + chunkSize);
        const placeholders = slice.map(() => '?').join(', ');
        if (isEntityKind) {
          const res = await db
            .prepare(
              `SELECT * FROM ledger_entities WHERE household_id = ? AND entity_kind = ? AND id IN (${placeholders})`
            )
            .bind(hhId, col, ...slice)
            .all();
          for (const row of res.results ?? []) {
            map.set(String(row.id), row);
          }
        } else {
          const [tbl, pk] = tableMap[col];
          const res = await db
            .prepare(`SELECT * FROM ${tbl} WHERE household_id = ? AND ${pk} IN (${placeholders})`)
            .bind(hhId, ...slice)
            .all();
          for (const row of res.results ?? []) {
            map.set(String(row[pk]), row);
          }
        }
      }
      return map;
    };

    const allowedDependentAccountIds =
      role === 'dependent' && Array.isArray(upserts.transactions) && upserts.transactions.length > 0
        ? new Set(
            (
              (
                await db
                  .prepare(
                    'SELECT id, owner_id AS ownerId, type FROM ledger_accounts WHERE household_id = ? AND deleted_at IS NULL'
                  )
                  .bind(hhId)
                  .all()
              ).results ?? []
            )
              .filter((a) => String(a.ownerId) === String(scopedMemberId) || a.type === 'cash')
              .map((a) => String(a.id))
          )
        : null;

    if (allowedDependentAccountIds && Array.isArray(upserts.accounts)) {
      for (const acc of upserts.accounts) {
        if (String(acc.ownerId) === String(scopedMemberId) || acc.type === 'cash') {
          allowedDependentAccountIds.add(String(acc.id));
        }
      }
    }

    const currentMeta = await ensureHouseholdNormalized(hhId);
    const currentRevision = currentMeta ? Number(currentMeta.revision) : 0;
    const nextRevision = currentRevision + 1;
    const conflicts = [];
    const writeStatements = [];
    let appliedCount = 0;

    const serverChanges =
      baseRev > 0 && currentRevision > baseRev
        ? await queryChangesBetweenD1(hhId, baseRev, currentRevision)
        : {
            sinceRevision: baseRev,
            revision: currentRevision,
            updatedAt: currentMeta?.updatedAt ?? null,
            upserts: {},
            deletes: {},
          };

    const processCol = async (col, isEntityKind = false) => {
        const colUpserts = Array.isArray(upserts[col]) ? upserts[col] : [];
        const colDeletes = Array.isArray(deletes[col]) ? deletes[col] : [];
        if (colUpserts.length === 0 && colDeletes.length === 0) return;

        const neededIds = [
          ...colUpserts.map((item) => String(col === 'budgets' ? item.categoryId ?? item.id : item.id)),
          ...colDeletes.map((rawDelId) => String(rawDelId)),
        ];
        const existingMap = await prefetchExistingMap(col, neededIds, isEntityKind);

        for (let i = 0; i < colUpserts.length; i += 1) {
          const item = colUpserts[i];
          const itemId = String(col === 'budgets' ? item.categoryId ?? item.id : item.id);
          const existing = existingMap.get(itemId) ?? null;

          if (role === 'dependent') {
            if (existing) {
              const existingOwner = col === 'transactions' ? existing.member_id : existing.owner_id;
              if (col === 'goals') {
                if (!existingOwner || existingOwner !== scopedMemberId) {
                  throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
                }
              } else if (existingOwner && existingOwner !== scopedMemberId) {
                throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
              }
            }
            if (col === 'transactions' && allowedDependentAccountIds) {
              if (item.accountId && !allowedDependentAccountIds.has(String(item.accountId))) {
                throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
              }
              if (item.toAccountId && !allowedDependentAccountIds.has(String(item.toAccountId))) {
                throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
              }
            }
          }

          const decision = evaluateEntryConflict({
            collection: col,
            id: itemId,
            existingRow: existing,
            incomingItem: item,
            isDelete: false,
            baseRevision: baseRev,
            strategy,
            clientUpdatedAt: item.updatedAt ?? effectiveClientTs,
            force,
          });
          if (decision.conflict) conflicts.push(decision.conflict);
          if (!decision.applyClient) continue;

          const sortIdx = existing ? Number(existing.sort_index ?? i) : currentRevision * 1000 + i;
          if (col === 'accounts') {
            writeStatements.push(
              buildAccountUpsertStmt(hhId, mapAccountToRow(item, sortIdx, nextRevision, now), nextRevision, now)
            );
          } else if (col === 'categories') {
            writeStatements.push(
              buildCategoryUpsertStmt(hhId, mapCategoryToRow(item, sortIdx, nextRevision, now), nextRevision, now)
            );
            if (item.budgetLimit !== undefined || item.monthlyBudget !== undefined) {
              writeStatements.push(
                buildBudgetUpsertStmt(hhId, mapBudgetToRow(item, nextRevision, now), nextRevision, now)
              );
            }
          } else if (col === 'budgets') {
            writeStatements.push(
              buildBudgetUpsertStmt(hhId, mapBudgetToRow(item, nextRevision, now), nextRevision, now)
            );
          } else if (col === 'goals') {
            writeStatements.push(
              buildGoalUpsertStmt(hhId, mapGoalToRow(item, sortIdx, nextRevision, now), nextRevision, now)
            );
          } else if (col === 'transactions') {
            writeStatements.push(
              buildTxUpsertStmt(hhId, mapTransactionToRow(item, sortIdx, nextRevision, now), nextRevision, now)
            );
          } else if (isEntityKind) {
            writeStatements.push(
              buildEntityUpsertStmt(hhId, mapEntityToRow(col, item, sortIdx, nextRevision, now), nextRevision, now)
            );
          }
          appliedCount += 1;
        }

        for (const rawDelId of colDeletes) {
          const itemId = String(rawDelId);
          const existing = existingMap.get(itemId) ?? null;
          if (!existing || existing.deleted_at) continue;

          if (role === 'dependent') {
            const existingOwner = col === 'transactions' ? existing.member_id : existing.owner_id;
            if (!existingOwner || existingOwner !== scopedMemberId) {
              throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
            }
          }

          const decision = evaluateEntryConflict({
            collection: col,
            id: itemId,
            existingRow: existing,
            incomingItem: null,
            isDelete: true,
            baseRevision: baseRev,
            strategy,
            clientUpdatedAt: effectiveClientTs,
            force,
          });
          if (decision.conflict) conflicts.push(decision.conflict);
          if (!decision.applyClient) continue;

          if (isEntityKind) {
            writeStatements.push(
              db
                .prepare(
                  'UPDATE ledger_entities SET deleted_at = ?, revision = ?, updated_at = ? WHERE household_id = ? AND entity_kind = ? AND id = ?'
                )
                .bind(now, nextRevision, now, hhId, col, itemId)
            );
          } else {
            const [tbl, pk] = tableMap[col];
            writeStatements.push(
              db
                .prepare(
                  `UPDATE ${tbl} SET deleted_at = ?, revision = ?, updated_at = ? WHERE household_id = ? AND ${pk} = ?`
                )
                .bind(now, nextRevision, now, hhId, itemId)
            );
          }
          appliedCount += 1;
        }
      };

      await processCol('accounts', false);
      await processCol('categories', false);
      await processCol('budgets', false);
      await processCol('goals', false);
      await processCol('transactions', false);
      for (const kind of ENTITY_KINDS) {
        await processCol(kind, true);
      }

      const hh = await getHousehold(hhId);
      let nextSettingsJson =
        currentMeta?.settingsJson ??
        JSON.stringify({ householdName: hh?.name || 'Household', baseCurrency: 'INR' });
      if (delta.settings && typeof delta.settings === 'object') {
        const mergedSettings = {
          ...(currentMeta?.settingsJson ? JSON.parse(currentMeta.settingsJson) : {}),
          ...delta.settings,
        };
        if (hh) {
          mergedSettings.planTier = hh.planTier;
          mergedSettings.trialEndsAt = hh.trialEndsAt ?? undefined;
        }
        nextSettingsJson = JSON.stringify(mergedSettings);
        appliedCount += 1;
      }

      let nextEmergencyJson = currentMeta?.emergencyJson ?? null;
      if (delta.emergencyDeleted) {
        nextEmergencyJson = null;
        appliedCount += 1;
      } else if (delta.emergencyInfo !== undefined) {
        nextEmergencyJson = delta.emergencyInfo ? JSON.stringify(delta.emergencyInfo) : null;
        appliedCount += 1;
      }

      const effectiveRevision = appliedCount > 0 ? nextRevision : currentRevision;
      const metaStatements =
        appliedCount > 0 || !currentMeta
          ? [
              !currentMeta
                ? db
                    .prepare(
                      `INSERT INTO household_meta (
                         household_id, version, revision, settings_json, emergency_json, extra_json,
                         updated_at, updated_by_member_id, updated_by_name
                       )
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                    )
                    .bind(
                      hhId,
                      3,
                      effectiveRevision,
                      nextSettingsJson,
                      nextEmergencyJson,
                      JSON.stringify({ aliasFlags: {}, passthrough: {} }),
                      now,
                      actor?.memberId ?? null,
                      actor?.memberName ?? null
                    )
                : db
                    .prepare(
                      `UPDATE household_meta SET
                         version = ?,
                         revision = ?,
                         settings_json = ?,
                         emergency_json = ?,
                         extra_json = ?,
                         updated_at = ?,
                         updated_by_member_id = ?,
                         updated_by_name = ?
                       WHERE household_id = ? AND revision = ?`
                    )
                    .bind(
                      currentMeta.version ?? 3,
                      effectiveRevision,
                      nextSettingsJson,
                      nextEmergencyJson,
                      currentMeta.extraJson ?? JSON.stringify({ aliasFlags: {}, passthrough: {} }),
                      now,
                      actor?.memberId ?? currentMeta.updatedByMemberId ?? null,
                      actor?.memberName ?? currentMeta.updatedByName ?? null,
                      hhId,
                      currentRevision
                    ),
            ]
          : [];

      const auditStatements =
        appliedCount > 0 && auditEntry && auditEntry.summary
          ? [
              db
                .prepare(
                  `INSERT INTO activity_log (id, household_id, member_id, member_name, member_avatar, action, summary, entity_type, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                )
                .bind(
                  `act-${Date.now()}-${randomHex(3)}`,
                  hhId,
                  actor?.memberId ?? 'm-shared',
                  actor?.memberName ?? 'Household',
                  actor?.memberAvatar ?? '🏡',
                  auditEntry.action ?? 'delta_sync',
                  auditEntry.summary,
                  auditEntry.entityType ?? 'sync',
                  now
                ),
              db
                .prepare(
                  `DELETE FROM activity_log
                   WHERE household_id = ? AND id NOT IN (
                     SELECT id FROM activity_log WHERE household_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 250
                   )`
                )
                .bind(hhId, hhId),
            ]
          : [];

      if (metaStatements.length > 0 || writeStatements.length > 0) {
        const casGuard = buildCasGuardStatements(hhId, Boolean(currentMeta), currentRevision);
        // Single-transaction atomic D1 batch: CAS guard + all row mutations + household_meta revision bump + audit
        const atomicBatch = [...casGuard, ...writeStatements, ...metaStatements, ...auditStatements];
        if (atomicBatch.length > MAX_ATOMIC_BATCH_STATEMENTS) {
          throw Object.assign(new Error('DELTA_TOO_LARGE_FOR_ATOMIC_BATCH'), { statusCode: 413 });
        }
        try {
          await db.batch(atomicBatch);
        } catch (err) {
          if (isCasConstraintError(err)) {
            throw Object.assign(new Error('DELTA_REVISION_RACE'), { statusCode: 409 });
          }
          throw err;
        }
      }

      serverChanges.revision = effectiveRevision;
      return {
        ok: true,
        revision: effectiveRevision,
        updatedAt: appliedCount > 0 ? now : currentMeta?.updatedAt ?? now,
        appliedCount,
        conflicts,
        serverChanges,
        activity: await listActivity(hhId),
      };
  }

  async function searchTransactions(
    householdId = 'default',
    params = {},
    role = 'admin',
    sessionMemberId = null
  ) {
    const hhId = householdId || 'default';
    const meta = await ensureHouseholdNormalized(hhId);
    const q = buildTransactionSearchQuery(hhId, params, role, sessionMemberId);
    const [rowsRes, aggRes] = await db.batch([
      db.prepare(q.itemsSql).bind(...q.itemsBinds),
      db.prepare(q.summarySql).bind(...q.binds),
    ]);
    const items = (rowsRes?.results ?? []).map((r) => JSON.parse(r.data_json));
    const agg = (aggRes?.results ?? [])[0] || {};
    const totalCount = Number(agg.totalCount || 0);
    const incomeMinor = Number(agg.incomeMinor || 0);
    const expenseMinor = Number(agg.expenseMinor || 0);
    const refundMinor = Number(agg.refundMinor || 0);
    const transferMinor = Number(agg.transferMinor || 0);

    return {
      ok: true,
      items,
      totalCount,
      limit: q.limit,
      offset: q.offset,
      hasMore: q.offset + items.length < totalCount,
      revision: meta ? Number(meta.revision) : 0,
      summary: {
        incomeMinor,
        expenseMinor,
        refundMinor,
        transferMinor,
        netMinor: incomeMinor + refundMinor - expenseMinor,
      },
    };
  }

  async function assertDependentTxOwnershipD1(hhId, txId, memberId) {
    if (!txId || !memberId) {
      throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
    }
    const txRow = await db
      .prepare(
        'SELECT member_id AS memberId FROM ledger_transactions WHERE household_id = ? AND id = ? AND deleted_at IS NULL'
      )
      .bind(hhId, String(txId))
      .first();
    if (!txRow || String(txRow.memberId) !== String(memberId)) {
      throw Object.assign(new Error('DEPENDENT_SCOPE_FORBIDDEN'), { statusCode: 403 });
    }
  }

  async function saveReceipt(receipt, householdId = 'default', scope = null) {
    const hhId = householdId || 'default';
    const existing = await db
      .prepare('SELECT household_id AS householdId, tx_id AS txId FROM receipts WHERE id = ?')
      .bind(receipt.id)
      .first();
    if (existing && existing.householdId !== hhId) {
      throw Object.assign(new Error('FORBIDDEN_RECEIPT_CROSS_TENANT'), { statusCode: 403 });
    }
    if (scope?.role === 'dependent') {
      await ensureHouseholdNormalized(hhId);
      if (existing) {
        await assertDependentTxOwnershipD1(hhId, existing.txId, scope.memberId);
      }
      await assertDependentTxOwnershipD1(hhId, receipt.txId, scope.memberId);
    }
    await db
      .prepare(
        `INSERT INTO receipts (id, household_id, tx_id, file_name, mime_type, size_bytes, data_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           tx_id = excluded.tx_id,
           file_name = excluded.file_name,
           mime_type = excluded.mime_type,
           size_bytes = excluded.size_bytes,
           data_url = excluded.data_url,
           created_at = excluded.created_at
         WHERE receipts.household_id = excluded.household_id`
      )
      .bind(
        receipt.id,
        hhId,
        receipt.txId,
        receipt.fileName,
        receipt.mimeType,
        Number(receipt.sizeBytes || 0),
        receipt.dataUrl,
        receipt.createdAt || nowIso()
      )
      .run();
  }

  async function getReceipt(id, householdId = 'default', scope = null) {
    const hhId = householdId || 'default';
    const rec =
      (await db
        .prepare(
          `SELECT id, household_id AS householdId, tx_id AS txId, file_name AS fileName,
                  mime_type AS mimeType, size_bytes AS sizeBytes, data_url AS dataUrl, created_at AS createdAt
           FROM receipts WHERE id = ? AND household_id = ?`
        )
        .bind(id, hhId)
        .first()) ?? null;
    if (!rec) return null;
    if (scope?.role === 'dependent') {
      await ensureHouseholdNormalized(hhId);
      await assertDependentTxOwnershipD1(hhId, rec.txId, scope.memberId);
    }
    return rec;
  }

  async function listReceiptsMeta(householdId = 'default', scope = null) {
    const hhId = householdId || 'default';
    if (scope?.role === 'dependent') {
      await ensureHouseholdNormalized(hhId);
      const res = await db
        .prepare(
          `SELECT r.id, r.tx_id AS txId, r.file_name AS fileName, r.mime_type AS mimeType,
                  r.size_bytes AS sizeBytes, r.created_at AS createdAt
           FROM receipts r
           JOIN ledger_transactions lt
             ON lt.household_id = r.household_id AND lt.id = r.tx_id AND lt.deleted_at IS NULL
           WHERE r.household_id = ? AND lt.member_id = ?
           ORDER BY r.created_at DESC`
        )
        .bind(hhId, String(scope.memberId || '__none__'))
        .all();
      return res.results ?? [];
    }
    const res = await db
      .prepare(
        `SELECT id, tx_id AS txId, file_name AS fileName, mime_type AS mimeType,
                size_bytes AS sizeBytes, created_at AS createdAt
         FROM receipts WHERE household_id = ? ORDER BY created_at DESC`
      )
      .bind(hhId)
      .all();
    return res.results ?? [];
  }

  async function deleteReceipt(id, householdId = 'default', scope = null) {
    const hhId = householdId || 'default';
    if (scope?.role === 'dependent') {
      await ensureHouseholdNormalized(hhId);
      const existing = await db
        .prepare('SELECT tx_id AS txId FROM receipts WHERE id = ? AND household_id = ?')
        .bind(id, hhId)
        .first();
      if (existing) {
        await assertDependentTxOwnershipD1(hhId, existing.txId, scope.memberId);
      }
    }
    await db
      .prepare('DELETE FROM receipts WHERE id = ? AND household_id = ?')
      .bind(id, hhId)
      .run();
  }

  async function upsertGoogleUser({
    email,
    name,
    googleSub,
    avatarUrl,
    inviteCode,
    emailVerified,
  }) {
    if (emailVerified !== true) {
      throw Object.assign(new Error('GOOGLE_EMAIL_UNVERIFIED'), {
        code: 'google_email_unverified',
        statusCode: 400,
      });
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanSub = String(googleSub || '').trim();
    if (!cleanSub || !cleanEmail.includes('@')) {
      throw Object.assign(new Error('GOOGLE_TOKEN_EXCHANGE_FAILED'), {
        code: 'google_token_exchange_failed',
        statusCode: 400,
      });
    }

    const cleanName = String(name || '').trim() || cleanEmail.split('@')[0] || 'User';

    const existing = await db
      .prepare(
        `SELECT id, household_id AS householdId, email, name, role, member_id AS memberId, avatar,
                auth_provider AS authProvider, google_sub AS googleSub
         FROM users
         WHERE google_sub = ? OR lower(email) = ?
         ORDER BY CASE WHEN google_sub = ? THEN 0 ELSE 1 END
         LIMIT 1`
      )
      .bind(cleanSub, cleanEmail, cleanSub)
      .first();

    if (existing) {
      if (existing.googleSub && existing.googleSub !== cleanSub) {
        throw Object.assign(new Error('GOOGLE_ACCOUNT_MISMATCH'), {
          code: 'google_account_mismatch',
          statusCode: 409,
        });
      }
      if (!existing.googleSub || !existing.authProvider) {
        await db
          .prepare(
            `UPDATE users
             SET google_sub = COALESCE(NULLIF(google_sub, ''), ?),
                 auth_provider = COALESCE(NULLIF(auth_provider, ''), 'google')
             WHERE id = ?`
          )
          .bind(cleanSub, existing.id)
          .run();
      }
      return {
        userId: existing.id,
        householdId: existing.householdId,
        role: existing.role,
        memberId: existing.memberId,
        name: existing.name,
        email: existing.email,
        avatar: existing.avatar,
        isNewUser: false,
      };
    }

    const now = nowIso();
    const userId = `usr-${Date.now()}-${randomHex(3)}`;
    const memberId = `m-${Date.now()}-${randomHex(2)}`;
    let targetHouseholdId = `hh-${Date.now()}-${randomHex(3)}`;
    let effectiveRole = 'admin';
    let usedInviteCode = null;
    let grantedByUserId = null;
    const statements = [];

    const trimmedInvite = inviteCode ? String(inviteCode).trim() : '';
    if (trimmedInvite) {
      const inv = await getInviteByCode(trimmedInvite);
      if (!inv || !inv.valid) {
        throw Object.assign(new Error('GOOGLE_INVITE_INVALID'), {
          code: 'google_invite_invalid',
          statusCode: 400,
        });
      }
      if (inv.invitedEmail && inv.invitedEmail.toLowerCase() !== cleanEmail) {
        throw Object.assign(new Error('GOOGLE_INVITE_INVALID'), {
          code: 'google_invite_invalid',
          statusCode: 400,
        });
      }
      targetHouseholdId = inv.householdId;
      effectiveRole = ['admin', 'partner', 'dependent', 'advisor'].includes(inv.role)
        ? inv.role
        : 'partner';
      usedInviteCode = inv.code;
      grantedByUserId = inv.createdByUserId ?? null;

      const invUpdate = await db
        .prepare('UPDATE invites SET used_by_user_id = ?, used_at = ? WHERE code = ? AND used_at IS NULL')
        .bind(userId, now, usedInviteCode)
        .run();
      if (!invUpdate?.meta?.changes) {
        throw Object.assign(new Error('GOOGLE_INVITE_INVALID'), {
          code: 'google_invite_invalid',
          statusCode: 400,
        });
      }
    } else {
      const firstName = cleanName.split(/\s+/)[0] || 'Family';
      const householdName = `${firstName}'s Household`;
      statements.push(
        db
          .prepare(
            `INSERT INTO households (id, name, plan_tier, plan_status, billing_cycle, trial_ends_at, created_at)
             VALUES (?, ?, 'free', 'active', 'yearly', NULL, ?)`
          )
          .bind(targetHouseholdId, householdName, now)
      );
    }

    const avatar = resolveEmojiAvatar(avatarUrl, effectiveRole);
    statements.push(
      db
        .prepare(
          `INSERT INTO users (id, household_id, email, name, role, member_id, avatar, password_hash, password_salt, auth_provider, google_sub, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, '', '', 'google', ?, ?)`
        )
        .bind(
          userId,
          targetHouseholdId,
          cleanEmail,
          cleanName,
          effectiveRole,
          memberId,
          avatar,
          cleanSub,
          now
        )
    );

    if (effectiveRole === 'advisor') {
      statements.push(
        db
          .prepare(
            `INSERT INTO advisor_grants (
              id, household_id, advisor_user_id, advisor_email, advisor_name, granted_by_user_id,
              status, granted_at, revoked_at, revoked_by_user_id
            ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL, NULL)
            ON CONFLICT(household_id, advisor_user_id) DO UPDATE SET
              status = 'active', granted_at = excluded.granted_at, revoked_at = NULL, revoked_by_user_id = NULL`
          )
          .bind(
            `adv-${Date.now()}-${randomHex(3)}`,
            targetHouseholdId,
            userId,
            cleanEmail,
            cleanName,
            grantedByUserId ?? userId,
            now
          )
      );
    }

    try {
      await db.batch(statements);
    } catch (err) {
      if (usedInviteCode) {
        await db
          .prepare('UPDATE invites SET used_by_user_id = NULL, used_at = NULL WHERE code = ? AND used_by_user_id = ?')
          .bind(usedInviteCode, userId)
          .run();
      }
      throw err;
    }

    return {
      userId,
      householdId: targetHouseholdId,
      role: effectiveRole,
      memberId,
      name: cleanName,
      email: cleanEmail,
      avatar,
      isNewUser: true,
    };
  }

  async function grantAdvisorAccess({
    householdId,
    advisorUserId,
    advisorEmail,
    advisorName,
    grantedByUserId,
  }) {
    const id = `adv-${Date.now()}-${randomHex(3)}`;
    const now = nowIso();
    await db
      .prepare(
        `INSERT INTO advisor_grants (
          id, household_id, advisor_user_id, advisor_email, advisor_name, granted_by_user_id,
          status, granted_at, revoked_at, revoked_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL, NULL)
        ON CONFLICT(household_id, advisor_user_id) DO UPDATE SET
          advisor_email = excluded.advisor_email,
          advisor_name = excluded.advisor_name,
          granted_by_user_id = excluded.granted_by_user_id,
          status = 'active',
          granted_at = excluded.granted_at,
          revoked_at = NULL,
          revoked_by_user_id = NULL`
      )
      .bind(
        id,
        householdId,
        advisorUserId,
        String(advisorEmail || '').trim().toLowerCase(),
        String(advisorName || 'Advisor').trim(),
        grantedByUserId ?? null,
        now
      )
      .run();
    return await db
      .prepare(
        `SELECT id, household_id AS householdId, advisor_user_id AS advisorUserId,
                advisor_email AS advisorEmail, advisor_name AS advisorName,
                status, granted_at AS grantedAt, revoked_at AS revokedAt
         FROM advisor_grants WHERE household_id = ? AND advisor_user_id = ?`
      )
      .bind(householdId, advisorUserId)
      .first();
  }

  async function hasActiveAdvisorGrant(householdId, advisorUserId) {
    if (!householdId || !advisorUserId) return false;
    const row = await db
      .prepare('SELECT status FROM advisor_grants WHERE household_id = ? AND advisor_user_id = ?')
      .bind(householdId, advisorUserId)
      .first();
    return Boolean(row && row.status === 'active');
  }

  async function listAdvisorClients(advisorUserId) {
    if (!advisorUserId) return [];
    const res = await db
      .prepare(
        `SELECT ag.id AS grantId, ag.household_id AS householdId, h.name AS householdName,
                h.plan_tier AS planTier, ag.status, ag.granted_at AS grantedAt,
                COALESCE(hm.updated_at, hs.updated_at) AS lastSyncedAt
         FROM advisor_grants ag
         JOIN households h ON h.id = ag.household_id
         LEFT JOIN household_meta hm ON hm.household_id = ag.household_id
         LEFT JOIN household_state hs ON hs.id = ag.household_id
         WHERE ag.advisor_user_id = ? AND ag.status = 'active'
         ORDER BY ag.granted_at DESC`
      )
      .bind(advisorUserId)
      .all();
    return res.results ?? [];
  }

  async function listHouseholdAdvisorGrants(householdId) {
    if (!householdId) return [];
    const res = await db
      .prepare(
        `SELECT id, household_id AS householdId, advisor_user_id AS advisorUserId,
                advisor_email AS advisorEmail, advisor_name AS advisorName,
                granted_by_user_id AS grantedByUserId, status,
                granted_at AS grantedAt, revoked_at AS revokedAt
         FROM advisor_grants
         WHERE household_id = ?
         ORDER BY granted_at DESC`
      )
      .bind(householdId)
      .all();
    return res.results ?? [];
  }

  async function revokeAdvisorGrant(householdId, grantId, revokedByUserId) {
    const now = nowIso();
    const res = await db
      .prepare(
        `UPDATE advisor_grants
         SET status = 'revoked', revoked_at = ?, revoked_by_user_id = ?
         WHERE id = ? AND household_id = ? AND status = 'active'`
      )
      .bind(now, revokedByUserId ?? null, grantId, householdId)
      .run();
    return {
      ok: Boolean(res?.meta?.changes),
      grantId,
      revokedAt: now,
    };
  }

  async function switchAdvisorSessionHousehold(rawToken, targetHouseholdId, advisorUserId) {
    if (!rawToken || !targetHouseholdId || !advisorUserId) {
      return { ok: false, error: 'INVALID_REQUEST' };
    }
    if (!(await hasActiveAdvisorGrant(targetHouseholdId, advisorUserId))) {
      return { ok: false, error: 'GRANT_REVOKED' };
    }
    const tokenHash = await sha256Hex(rawToken);
    const upd = await db
      .prepare(
        `UPDATE sessions SET household_id = ?, role = 'advisor' WHERE token_hash = ? AND user_id = ?`
      )
      .bind(targetHouseholdId, tokenHash, advisorUserId)
      .run();
    if (!upd?.meta?.changes) return { ok: false, error: 'SESSION_NOT_FOUND' };
    const updated = await getSessionByToken(rawToken);
    return updated ? { ok: true, session: updated } : { ok: false, error: 'SESSION_NOT_FOUND' };
  }

  async function acceptInvite({ code, user }) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) return { ok: false, error: 'INVALID_OR_EXPIRED_INVITE' };
    const inv = await getInviteByCode(cleanCode);
    if (!inv || !inv.valid) return { ok: false, error: 'INVALID_OR_EXPIRED_INVITE' };
    if (inv.invitedEmail && String(user?.email || '').trim().toLowerCase() !== inv.invitedEmail.toLowerCase()) {
      return { ok: false, error: 'INVITE_EMAIL_MISMATCH' };
    }
    if (inv.role !== 'advisor') {
      return { ok: false, error: 'INVITE_REQUIRES_SIGNUP' };
    }
    const now = nowIso();
    const used = await db
      .prepare('UPDATE invites SET used_by_user_id = ?, used_at = ? WHERE code = ? AND used_at IS NULL')
      .bind(user.userId, now, inv.code)
      .run();
    if (!used?.meta?.changes) return { ok: false, error: 'INVALID_OR_EXPIRED_INVITE' };
    const grant = await grantAdvisorAccess({
      householdId: inv.householdId,
      advisorUserId: user.userId,
      advisorEmail: user.email,
      advisorName: user.name,
      grantedByUserId: inv.createdByUserId ?? null,
    });
    // Always mint a brand-new read-only 'advisor' session for the target household;
    // never mutate the caller's existing home-household session (prevents admin privilege escalation).
    const minted = await createSession({
      userId: user.userId,
      householdId: inv.householdId,
      role: 'advisor',
    });
    const newSession = await getSessionByToken(minted.token);
    return {
      ok: true,
      grant,
      householdId: inv.householdId,
      householdName: inv.householdName,
      session: newSession ? { ...newSession, token: minted.token } : null,
    };
  }

  async function createSupportCase({ householdId, userId, category, message, appVersion, pagePath }) {
    const id = `case-${Date.now()}-${randomHex(3)}`;
    const refCode = generateSupportRefCode(randomHex);
    const now = nowIso();
    const messageRedacted = redactSupportMessage(message);
    await db.batch([
      db
        .prepare(
          `INSERT INTO support_cases (
            id, ref_code, household_id, user_id, category, message_redacted,
            app_version, page_path, status, operator_note, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?, ?)`
        )
        .bind(
          id,
          refCode,
          householdId ?? null,
          userId ?? null,
          String(category || 'general').slice(0, 40),
          messageRedacted,
          appVersion ? String(appVersion).slice(0, 40) : null,
          pagePath ? String(pagePath).slice(0, 200) : null,
          now,
          now
        ),
      db
        .prepare(
          `INSERT INTO support_audit_log (id, case_id, actor, action, detail, created_at)
           VALUES (?, ?, ?, 'created', ?, ?)`
        )
        .bind(
          `aud-${Date.now()}-${randomHex(2)}`,
          id,
          userId || 'anonymous',
          `Case ${refCode} opened (${String(category || 'general')})`,
          now
        ),
    ]);
    return {
      id,
      refCode,
      status: 'open',
      messageRedacted,
      createdAt: now,
    };
  }

  async function listSupportCases(statusFilter = null) {
    if (statusFilter) {
      const res = await db
        .prepare(
          `SELECT id, ref_code AS refCode, category, message_redacted AS messageRedacted,
                  app_version AS appVersion, page_path AS pagePath, status,
                  operator_note AS operatorNote, created_at AS createdAt, updated_at AS updatedAt
           FROM support_cases WHERE status = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(String(statusFilter))
        .all();
      return res.results ?? [];
    }
    const res = await db
      .prepare(
        `SELECT id, ref_code AS refCode, category, message_redacted AS messageRedacted,
                app_version AS appVersion, page_path AS pagePath, status,
                operator_note AS operatorNote, created_at AS createdAt, updated_at AS updatedAt
         FROM support_cases ORDER BY created_at DESC LIMIT 100`
      )
      .all();
    return res.results ?? [];
  }

  async function updateSupportCase(caseId, { status, operatorNote, actor = 'operator' }) {
    const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
    const cur = await db
      .prepare('SELECT id, status, operator_note AS operatorNote FROM support_cases WHERE id = ?')
      .bind(caseId)
      .first();
    if (!cur) return null;
    const nextStatus = validStatuses.includes(status) ? status : cur.status;
    const nextNote = operatorNote !== undefined ? String(operatorNote).slice(0, 2000) : cur.operatorNote;
    const now = nowIso();
    await db.batch([
      db
        .prepare('UPDATE support_cases SET status = ?, operator_note = ?, updated_at = ? WHERE id = ?')
        .bind(nextStatus, nextNote, now, caseId),
      db
        .prepare(
          `INSERT INTO support_audit_log (id, case_id, actor, action, detail, created_at)
           VALUES (?, ?, ?, 'updated', ?, ?)`
        )
        .bind(`aud-${Date.now()}-${randomHex(2)}`, caseId, String(actor), `status -> ${nextStatus}`, now),
    ]);
    return await db
      .prepare(
        `SELECT id, ref_code AS refCode, category, message_redacted AS messageRedacted,
                app_version AS appVersion, page_path AS pagePath, status,
                operator_note AS operatorNote, created_at AS createdAt, updated_at AS updatedAt
         FROM support_cases WHERE id = ?`
      )
      .bind(caseId)
      .first();
  }

  async function getAppliedMigrations() {
    const res = await db
      .prepare('SELECT version, name, applied_at AS appliedAt FROM schema_migrations ORDER BY version ASC')
      .all();
    return res?.results ?? [];
  }

  return {
    getAppliedMigrations,
    getHousehold,
    updateHouseholdBilling,
    recordInvoice,
    recordInvoiceOutcome,
    refundHouseholdPayment,
    listInvoices,
    savePendingOrder,
    getPendingOrder,
    getHouseholdRevisionMeta,
    getSnapshot,
    updateSnapshot,
    applyDeltaSync,
    getChangesSince,
    searchTransactions,
    saveReceipt,
    getReceipt,
    listReceiptsMeta,
    deleteReceipt,
    createUser,
    verifyUserLogin,
    rotateUserPassword,
    createPasswordResetToken,
    consumePasswordResetToken,
    upsertGoogleUser,
    saveFeedback,
    listFeedback,
    createSession,
    getSessionByToken,
    deleteSessionByToken,
    createInvite,
    getInviteByCode,
    listInvites,
    acceptInvite,
    grantAdvisorAccess,
    hasActiveAdvisorGrant,
    listAdvisorClients,
    listHouseholdAdvisorGrants,
    revokeAdvisorGrant,
    switchAdvisorSessionHousehold,
    createSupportCase,
    listSupportCases,
    updateSupportCase,
    deleteHouseholdCascade,
  };
}
