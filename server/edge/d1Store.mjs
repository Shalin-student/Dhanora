import { randomHex, safeHexEqual, sha256Hex } from './billingCore.mjs';
import { hashPasswordAdaptive, verifyPasswordAdaptive } from './passwordCore.mjs';
import { generateSupportRefCode, redactSupportMessage } from './supportCore.mjs';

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
    if (!row || !row.passwordHash || !row.passwordSalt) return null;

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

  async function refundHouseholdPayment(householdId, invoiceId = null) {
    if (!householdId) return { ok: false, error: 'NO_REFUNDABLE_PAYMENT' };
    const target = invoiceId
      ? await db
          .prepare('SELECT id, status FROM billing_invoices WHERE id = ? AND household_id = ? LIMIT 1')
          .bind(String(invoiceId), householdId)
          .first()
      : await db
          .prepare(
            `SELECT id, status FROM billing_invoices
             WHERE household_id = ? AND status IN ('paid', 'sandbox_paid')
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
        const hh = await updateHouseholdBilling(householdId, {
          planTier: 'free',
          planStatus: 'refunded',
          planExpiresAt: null,
        });
        return { ok: true, alreadyRefunded: true, refundedInvoiceId: prevRefunded.id, household: hh };
      }
      return { ok: false, error: 'NO_REFUNDABLE_PAYMENT' };
    }

    if (target.status === 'refunded') {
      const hh = await updateHouseholdBilling(householdId, {
        planTier: 'free',
        planStatus: 'refunded',
        planExpiresAt: null,
      });
      return { ok: true, alreadyRefunded: true, refundedInvoiceId: target.id, household: hh };
    }

    if (target.status !== 'paid' && target.status !== 'sandbox_paid') {
      return { ok: false, error: 'PAYMENT_NOT_REFUNDABLE' };
    }

    await db
      .prepare(`UPDATE billing_invoices SET status = 'refunded' WHERE id = ? AND household_id = ?`)
      .bind(target.id, householdId)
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
      db.prepare('DELETE FROM household_state WHERE id = ?').bind(householdId),
      db.prepare('DELETE FROM users WHERE household_id = ?').bind(householdId),
      db.prepare('DELETE FROM households WHERE id = ?').bind(householdId),
    ]);
    return true;
  }

  async function getSnapshot(householdId = 'default') {
    const hhId = householdId || 'default';
    const row = await db
      .prepare(
        'SELECT revision, state_json, updated_at, updated_by_member_id, updated_by_name FROM household_state WHERE id = ?'
      )
      .bind(hhId)
      .first();
    const activity = await listActivity(hhId);
    const hh = await getHousehold(hhId);
    if (!row) {
      return {
        revision: 0,
        state: null,
        updatedAt: null,
        updatedBy: null,
        activity,
        household: hh,
      };
    }
    const parsedState = JSON.parse(row.state_json);
    if (hh && parsedState?.settings) {
      parsedState.settings.planTier = hh.planTier;
      parsedState.settings.trialEndsAt = hh.trialEndsAt ?? undefined;
    }
    return {
      revision: row.revision,
      state: parsedState,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by_member_id
        ? { memberId: row.updated_by_member_id, memberName: row.updated_by_name }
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

    const current = await db
      .prepare('SELECT revision, state_json, updated_at FROM household_state WHERE id = ?')
      .bind(hhId)
      .first();
    const currentRevision = current ? Number(current.revision) : 0;

    if (!force && currentRevision > 0 && baseRevision !== currentRevision) {
      return {
        conflict: true,
        snapshot: {
          revision: currentRevision,
          state: current ? JSON.parse(current.state_json) : null,
          updatedAt: current ? current.updated_at : null,
          activity: await listActivity(hhId),
        },
      };
    }

    const nextRevision = currentRevision + 1;
    const serialized = JSON.stringify(cleanState);

    if (force) {
      await db
        .prepare(
          `INSERT INTO household_state (id, revision, state_json, updated_at, updated_by_member_id, updated_by_name)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             revision = excluded.revision,
             state_json = excluded.state_json,
             updated_at = excluded.updated_at,
             updated_by_member_id = excluded.updated_by_member_id,
             updated_by_name = excluded.updated_by_name`
        )
        .bind(hhId, nextRevision, serialized, now, actor?.memberId ?? null, actor?.memberName ?? null)
        .run();
    } else if (currentRevision === 0) {
      const insRes = await db
        .prepare(
          `INSERT INTO household_state (id, revision, state_json, updated_at, updated_by_member_id, updated_by_name)
           VALUES (?, 1, ?, ?, ?, ?)
           ON CONFLICT(id) DO NOTHING`
        )
        .bind(hhId, serialized, now, actor?.memberId ?? null, actor?.memberName ?? null)
        .run();
      if (!insRes?.meta?.changes) {
        const latest = await db
          .prepare('SELECT revision, state_json, updated_at FROM household_state WHERE id = ?')
          .bind(hhId)
          .first();
        return {
          conflict: true,
          snapshot: {
            revision: latest ? Number(latest.revision) : 1,
            state: latest ? JSON.parse(latest.state_json) : null,
            updatedAt: latest ? latest.updated_at : null,
            activity: await listActivity(hhId),
          },
        };
      }
    } else {
      const updRes = await db
        .prepare(
          `UPDATE household_state
           SET revision = ?, state_json = ?, updated_at = ?, updated_by_member_id = ?, updated_by_name = ?
           WHERE id = ? AND revision = ?`
        )
        .bind(
          nextRevision,
          serialized,
          now,
          actor?.memberId ?? null,
          actor?.memberName ?? null,
          hhId,
          currentRevision
        )
        .run();
      if (!updRes?.meta?.changes) {
        const latest = await db
          .prepare('SELECT revision, state_json, updated_at FROM household_state WHERE id = ?')
          .bind(hhId)
          .first();
        return {
          conflict: true,
          snapshot: {
            revision: latest ? Number(latest.revision) : currentRevision,
            state: latest ? JSON.parse(latest.state_json) : null,
            updatedAt: latest ? latest.updated_at : null,
            activity: await listActivity(hhId),
          },
        };
      }
    }

    if (auditEntry && auditEntry.summary) {
      const entryId = `act-${Date.now()}-${randomHex(3)}`;
      await db.batch([
        db
          .prepare(
            `INSERT INTO activity_log (id, household_id, member_id, member_name, member_avatar, action, summary, entity_type, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            entryId,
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
      ]);
    }

    return {
      conflict: false,
      revision: nextRevision,
      updatedAt: now,
      activity: await listActivity(hhId),
    };
  }

  async function saveReceipt(receipt, householdId = 'default') {
    const hhId = householdId || 'default';
    const existing = await db
      .prepare('SELECT household_id AS householdId FROM receipts WHERE id = ?')
      .bind(receipt.id)
      .first();
    if (existing && existing.householdId !== hhId) {
      throw Object.assign(new Error('FORBIDDEN_RECEIPT_CROSS_TENANT'), { statusCode: 403 });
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

  async function getReceipt(id, householdId = 'default') {
    const hhId = householdId || 'default';
    return (
      (await db
        .prepare(
          `SELECT id, household_id AS householdId, tx_id AS txId, file_name AS fileName,
                  mime_type AS mimeType, size_bytes AS sizeBytes, data_url AS dataUrl, created_at AS createdAt
           FROM receipts WHERE id = ? AND household_id = ?`
        )
        .bind(id, hhId)
        .first()) ?? null
    );
  }

  async function listReceiptsMeta(householdId = 'default') {
    const res = await db
      .prepare(
        `SELECT id, tx_id AS txId, file_name AS fileName, mime_type AS mimeType,
                size_bytes AS sizeBytes, created_at AS createdAt
         FROM receipts WHERE household_id = ? ORDER BY created_at DESC`
      )
      .bind(householdId || 'default')
      .all();
    return res.results ?? [];
  }

  async function deleteReceipt(id, householdId = 'default') {
    await db
      .prepare('DELETE FROM receipts WHERE id = ? AND household_id = ?')
      .bind(id, householdId || 'default')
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
                hs.updated_at AS lastSyncedAt
         FROM advisor_grants ag
         JOIN households h ON h.id = ag.household_id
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
      .prepare('UPDATE sessions SET household_id = ? WHERE token_hash = ? AND user_id = ?')
      .bind(targetHouseholdId, tokenHash, advisorUserId)
      .run();
    if (!upd?.meta?.changes) return { ok: false, error: 'SESSION_NOT_FOUND' };
    const updated = await getSessionByToken(rawToken);
    return updated ? { ok: true, session: updated } : { ok: false, error: 'SESSION_NOT_FOUND' };
  }

  async function acceptInvite({ code, user, rawToken }) {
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
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      await db
        .prepare('UPDATE sessions SET household_id = ? WHERE token_hash = ? AND user_id = ?')
        .bind(inv.householdId, tokenHash, user.userId)
        .run();
    }
    const updatedSession = rawToken ? await getSessionByToken(rawToken) : null;
    return {
      ok: true,
      grant,
      householdId: inv.householdId,
      householdName: inv.householdName,
      session: updatedSession,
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
    getSnapshot,
    updateSnapshot,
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
