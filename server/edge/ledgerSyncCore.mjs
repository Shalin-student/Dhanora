/**
 * Shared normalized relational mapper, incremental delta sync engine, per-entry
 * conflict resolver, and SQL search query builder used identically by Node SQLite
 * (`server/db.mjs`) and Cloudflare D1 (`server/edge/d1Store.mjs`).
 */

export const NORMALIZED_SCHEMA_VERSION = 5;

export const ENTITY_KINDS = [
  'members',
  'recurring',
  'debts',
  'rules',
  'investments',
  'sips',
  'policies',
];

export const ALL_DELTA_COLLECTIONS = [
  'transactions',
  'accounts',
  'categories',
  'budgets',
  'goals',
  ...ENTITY_KINDS,
];

export function toMinorUnits(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromMinorUnits(minor) {
  if (minor === null || minor === undefined) return undefined;
  return Number((Number(minor) / 100).toFixed(2));
}

export function stripTransactionInlineReceipt(tx) {
  if (!tx || typeof tx !== 'object') return tx;
  if (!('receiptDataUrl' in tx)) return tx;
  const { receiptDataUrl: _omitted, ...rest } = tx;
  return rest;
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function mapAccountToRow(acc, index = 0, revision = 1, updatedAt = new Date().toISOString()) {
  return {
    id: String(acc.id),
    sortIndex: index,
    name: String(acc.name ?? ''),
    type: String(acc.type ?? 'checking'),
    ownerId: acc.ownerId ? String(acc.ownerId) : null,
    currency: String(acc.currency ?? 'INR'),
    initialBalanceMinor: toMinorUnits(acc.initialBalance ?? 0) ?? 0,
    creditLimitMinor: toMinorUnits(acc.creditLimit),
    isArchived: acc.isArchived ? 1 : 0,
    dataJson: JSON.stringify(acc),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

export function mapCategoryToRow(cat, index = 0, revision = 1, updatedAt = new Date().toISOString()) {
  const rawLimit = cat.budgetLimit ?? cat.monthlyBudget;
  return {
    id: String(cat.id),
    sortIndex: index,
    name: String(cat.name ?? ''),
    type: String(cat.type ?? 'expense'),
    icon: cat.icon ? String(cat.icon) : null,
    color: cat.color ? String(cat.color) : null,
    bucket: cat.bucket ? String(cat.bucket) : null,
    budgetLimitMinor: toMinorUnits(rawLimit),
    rollover: cat.rollover ? 1 : 0,
    dataJson: JSON.stringify(cat),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

export function mapBudgetToRow(budgetOrCat, revision = 1, updatedAt = new Date().toISOString()) {
  const categoryId = String(budgetOrCat.categoryId ?? budgetOrCat.id);
  const rawLimit =
    budgetOrCat.limitAmount ??
    budgetOrCat.budgetLimit ??
    budgetOrCat.monthlyBudget ??
    (budgetOrCat.limitMinor !== undefined ? fromMinorUnits(budgetOrCat.limitMinor) : undefined);
  const limitMinor =
    budgetOrCat.limitMinor !== undefined && budgetOrCat.limitMinor !== null
      ? Math.round(Number(budgetOrCat.limitMinor))
      : toMinorUnits(rawLimit);
  const payload = {
    id: categoryId,
    categoryId,
    bucket: budgetOrCat.bucket ?? undefined,
    budgetLimit: rawLimit !== undefined ? Number(rawLimit) : fromMinorUnits(limitMinor),
    rollover: Boolean(budgetOrCat.rollover),
    period: String(budgetOrCat.period ?? 'monthly'),
  };
  return {
    categoryId,
    bucket: payload.bucket ? String(payload.bucket) : null,
    limitMinor: limitMinor ?? 0,
    rollover: payload.rollover ? 1 : 0,
    period: payload.period,
    dataJson: JSON.stringify(payload),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

export function mapGoalToRow(goal, index = 0, revision = 1, updatedAt = new Date().toISOString()) {
  return {
    id: String(goal.id),
    sortIndex: index,
    name: String(goal.name ?? ''),
    targetMinor: toMinorUnits(goal.targetAmount ?? 0) ?? 0,
    currentMinor: toMinorUnits(goal.currentAmount ?? 0) ?? 0,
    targetDate: goal.targetDate ? String(goal.targetDate) : null,
    category: goal.category ? String(goal.category) : null,
    linkedAccountId: goal.linkedAccountId ? String(goal.linkedAccountId) : null,
    ownerId: goal.ownerId ? String(goal.ownerId) : null,
    priority: goal.priority ? String(goal.priority) : null,
    dataJson: JSON.stringify(goal),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

export function mapTransactionToRow(
  rawTx,
  index = 0,
  revision = 1,
  updatedAt = new Date().toISOString()
) {
  const tx = stripTransactionInlineReceipt(rawTx);
  const tags = Array.isArray(tx.tags) ? tx.tags.join(' ') : '';
  const baseAmt = tx.baseAmount !== undefined ? tx.baseAmount : tx.amount;
  return {
    id: String(tx.id),
    sortIndex: index,
    date: String(tx.date ?? ''),
    type: String(tx.type ?? 'expense'),
    amountMinor: toMinorUnits(tx.amount ?? 0) ?? 0,
    baseAmountMinor: toMinorUnits(baseAmt ?? 0) ?? 0,
    currency: String(tx.currency ?? 'INR'),
    merchant: String(tx.merchant ?? ''),
    categoryId: String(tx.categoryId ?? ''),
    accountId: String(tx.accountId ?? ''),
    toAccountId: tx.toAccountId ? String(tx.toAccountId) : null,
    memberId: String(tx.memberId ?? ''),
    status: String(tx.status ?? 'cleared'),
    note: tx.note ? String(tx.note) : '',
    tagsText: tags,
    createdAt: tx.createdAt ? String(tx.createdAt) : updatedAt,
    dataJson: JSON.stringify(tx),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

export function resolveEntityOwnerId(kind, item) {
  if (!item || typeof item !== 'object') return null;
  if (kind === 'members') return item.id ? String(item.id) : null;
  if (item.ownerId) return String(item.ownerId);
  if (item.memberId) return String(item.memberId);
  if (item.insuredMemberId) return String(item.insuredMemberId);
  return null;
}

export function mapEntityToRow(
  kind,
  item,
  index = 0,
  revision = 1,
  updatedAt = new Date().toISOString()
) {
  return {
    entityKind: kind,
    id: String(item.id),
    sortIndex: index,
    ownerId: resolveEntityOwnerId(kind, item),
    dataJson: JSON.stringify(item),
    revision,
    updatedAt,
    deletedAt: null,
  };
}

const STANDARD_STATE_KEYS = new Set([
  'version',
  'settings',
  'emergencyInfo',
  'accounts',
  'categories',
  'goals',
  'transactions',
  'members',
  'recurring',
  'debts',
  'rules',
  'investments',
  'sips',
  'policies',
]);

export function normalizeStateToRows(state, revision = 1, now = new Date().toISOString()) {
  if (!state || typeof state !== 'object') {
    return null;
  }

  const accounts = (Array.isArray(state.accounts) ? state.accounts : []).map((acc, i) =>
    mapAccountToRow(acc, i, revision, now)
  );
  const categories = (Array.isArray(state.categories) ? state.categories : []).map((cat, i) =>
    mapCategoryToRow(cat, i, revision, now)
  );
  const budgets = (Array.isArray(state.categories) ? state.categories : [])
    .filter((cat) => cat && (cat.budgetLimit !== undefined || cat.monthlyBudget !== undefined))
    .map((cat) => mapBudgetToRow(cat, revision, now));
  const goals = (Array.isArray(state.goals) ? state.goals : []).map((goal, i) =>
    mapGoalToRow(goal, i, revision, now)
  );
  const transactions = (Array.isArray(state.transactions) ? state.transactions : []).map((tx, i) =>
    mapTransactionToRow(tx, i, revision, now)
  );

  const entities = [];
  const aliasFlags = {
    hasInvestmentsKey: 'investments' in state,
    hasHoldingsKey: 'holdings' in state && !('investments' in state),
    hasPoliciesKey: 'policies' in state,
    hasInsurancePoliciesKey: 'insurancePolicies' in state && !('policies' in state),
    hasSipsKey: 'sips' in state,
  };

  const investmentsList = Array.isArray(state.investments)
    ? state.investments
    : Array.isArray(state.holdings)
      ? state.holdings
      : [];
  const policiesList = Array.isArray(state.policies)
    ? state.policies
    : Array.isArray(state.insurancePolicies)
      ? state.insurancePolicies
      : [];

  const kindArrays = {
    members: Array.isArray(state.members) ? state.members : [],
    recurring: Array.isArray(state.recurring) ? state.recurring : [],
    debts: Array.isArray(state.debts) ? state.debts : [],
    rules: Array.isArray(state.rules) ? state.rules : [],
    investments: investmentsList,
    sips: Array.isArray(state.sips) ? state.sips : [],
    policies: policiesList,
  };

  for (const kind of ENTITY_KINDS) {
    const arr = kindArrays[kind] || [];
    for (let i = 0; i < arr.length; i += 1) {
      if (arr[i] && arr[i].id !== undefined) {
        entities.push(mapEntityToRow(kind, arr[i], i, revision, now));
      }
    }
  }

  const passthrough = {};
  for (const [k, v] of Object.entries(state)) {
    if (!STANDARD_STATE_KEYS.has(k) && k !== 'holdings' && k !== 'insurancePolicies') {
      passthrough[k] = v;
    }
  }

  const meta = {
    version: Number(state.version ?? 3),
    revision,
    settingsJson: JSON.stringify(state.settings ?? {}),
    emergencyJson: state.emergencyInfo ? JSON.stringify(state.emergencyInfo) : null,
    extraJson: JSON.stringify({ aliasFlags, passthrough }),
    updatedAt: now,
  };

  return {
    meta,
    accounts,
    categories,
    budgets,
    goals,
    transactions,
    entities,
  };
}

export function assembleStateFromRows({
  meta,
  accounts = [],
  categories = [],
  budgets = [],
  goals = [],
  transactions = [],
  entities = [],
  household = null,
}) {
  if (!meta) return null;

  const settings = meta.settingsJson ? JSON.parse(meta.settingsJson) : {};
  if (household && settings && typeof settings === 'object') {
    settings.planTier = household.planTier;
    settings.trialEndsAt = household.trialEndsAt ?? undefined;
  }

  const emergencyInfo = meta.emergencyJson ? JSON.parse(meta.emergencyJson) : undefined;
  const extra = meta.extraJson ? JSON.parse(meta.extraJson) : {};
  const aliasFlags = extra?.aliasFlags ?? {};
  const passthrough = extra?.passthrough ?? {};

  const budgetByCat = new Map();
  for (const b of budgets) {
    if (b.deleted_at || b.deletedAt) continue;
    const catId = b.category_id ?? b.categoryId;
    budgetByCat.set(catId, b);
  }

  const parsedCategories = categories
    .filter((r) => !(r.deleted_at || r.deletedAt))
    .map((r) => {
      const cat = JSON.parse(r.data_json ?? r.dataJson);
      const bRow = budgetByCat.get(cat.id);
      if (bRow) {
        const limitMinor = bRow.limit_minor ?? bRow.limitMinor;
        const limitVal = fromMinorUnits(limitMinor);
        if ('monthlyBudget' in cat && !('budgetLimit' in cat)) {
          cat.monthlyBudget = limitVal;
        } else if (limitVal !== undefined) {
          cat.budgetLimit = limitVal;
        }
        if (bRow.bucket) cat.bucket = bRow.bucket;
        if (bRow.rollover !== undefined && bRow.rollover !== null) {
          cat.rollover = Boolean(bRow.rollover);
        }
      }
      return cat;
    });

  const parsedAccounts = accounts
    .filter((r) => !(r.deleted_at || r.deletedAt))
    .map((r) => JSON.parse(r.data_json ?? r.dataJson));

  const parsedGoals = goals
    .filter((r) => !(r.deleted_at || r.deletedAt))
    .map((r) => JSON.parse(r.data_json ?? r.dataJson));

  const parsedTransactions = transactions
    .filter((r) => !(r.deleted_at || r.deletedAt))
    .map((r) => JSON.parse(r.data_json ?? r.dataJson));

  const grouped = {
    members: [],
    recurring: [],
    debts: [],
    rules: [],
    investments: [],
    sips: [],
    policies: [],
  };

  for (const row of entities) {
    if (row.deleted_at || row.deletedAt) continue;
    const kind = row.entity_kind ?? row.entityKind;
    if (grouped[kind]) {
      grouped[kind].push(JSON.parse(row.data_json ?? row.dataJson));
    }
  }

  const assembled = {
    version: Number(meta.version ?? 3),
    settings,
    members: grouped.members,
    accounts: parsedAccounts,
    categories: parsedCategories,
    transactions: parsedTransactions,
    recurring: grouped.recurring,
    goals: parsedGoals,
    debts: grouped.debts,
    rules: grouped.rules,
    ...passthrough,
  };

  if (aliasFlags.hasHoldingsKey) {
    assembled.holdings = grouped.investments;
  } else if (aliasFlags.hasInvestmentsKey || grouped.investments.length > 0) {
    assembled.investments = grouped.investments;
  }

  if (aliasFlags.hasSipsKey || grouped.sips.length > 0) {
    assembled.sips = grouped.sips;
  }

  if (aliasFlags.hasInsurancePoliciesKey) {
    assembled.insurancePolicies = grouped.policies;
  } else if (aliasFlags.hasPoliciesKey || grouped.policies.length > 0) {
    assembled.policies = grouped.policies;
  }

  if (emergencyInfo !== undefined) {
    assembled.emergencyInfo = emergencyInfo;
  }

  return assembled;
}

/**
 * Computes a minimal delta payload between two AppState snapshots so only
 * added/edited/deleted entries are transmitted over the wire.
 */
export function computeStateDelta(prevState, nextState) {
  const upserts = {};
  const deletes = {};
  let changeCount = 0;

  const getCollection = (st, col) => {
    if (!st || typeof st !== 'object') return [];
    if (col === 'investments') {
      return Array.isArray(st.investments)
        ? st.investments
        : Array.isArray(st.holdings)
          ? st.holdings
          : [];
    }
    if (col === 'policies') {
      return Array.isArray(st.policies)
        ? st.policies
        : Array.isArray(st.insurancePolicies)
          ? st.insurancePolicies
          : [];
    }
    if (col === 'budgets') {
      return (Array.isArray(st.categories) ? st.categories : [])
        .filter((c) => c && (c.budgetLimit !== undefined || c.monthlyBudget !== undefined))
        .map((c) => ({
          id: c.id,
          categoryId: c.id,
          bucket: c.bucket,
          budgetLimit: c.budgetLimit ?? c.monthlyBudget,
          rollover: Boolean(c.rollover),
        }));
    }
    return Array.isArray(st[col]) ? st[col] : [];
  };

  for (const col of ALL_DELTA_COLLECTIONS) {
    const prevArr = getCollection(prevState, col);
    const nextArr = getCollection(nextState, col);
    const prevMap = new Map();
    for (let i = 0; i < prevArr.length; i += 1) {
      const item = prevArr[i];
      if (!item || item.id === undefined) continue;
      const clean = col === 'transactions' ? stripTransactionInlineReceipt(item) : item;
      prevMap.set(String(item.id), canonicalJson(clean));
    }

    const nextIds = new Set();
    const colUpserts = [];
    for (let i = 0; i < nextArr.length; i += 1) {
      const item = nextArr[i];
      if (!item || item.id === undefined) continue;
      const id = String(item.id);
      nextIds.add(id);
      const clean = col === 'transactions' ? stripTransactionInlineReceipt(item) : item;
      const nextJson = canonicalJson(clean);
      if (prevMap.get(id) !== nextJson) {
        colUpserts.push(clean);
      }
    }

    const colDeletes = [];
    for (const prevId of prevMap.keys()) {
      if (!nextIds.has(prevId)) {
        colDeletes.push(prevId);
      }
    }

    if (colUpserts.length > 0) {
      upserts[col] = colUpserts;
      changeCount += colUpserts.length;
    }
    if (colDeletes.length > 0) {
      deletes[col] = colDeletes;
      changeCount += colDeletes.length;
    }
  }

  let settings;
  if (canonicalJson(prevState?.settings ?? null) !== canonicalJson(nextState?.settings ?? null)) {
    settings = nextState?.settings;
    changeCount += 1;
  }

  let emergencyInfo;
  let emergencyDeleted = false;
  if (
    canonicalJson(prevState?.emergencyInfo ?? null) !==
    canonicalJson(nextState?.emergencyInfo ?? null)
  ) {
    if (nextState?.emergencyInfo) {
      emergencyInfo = nextState.emergencyInfo;
    } else {
      emergencyDeleted = true;
    }
    changeCount += 1;
  }

  return {
    hasChanges: changeCount > 0,
    changeCount,
    upserts,
    deletes,
    ...(settings !== undefined ? { settings } : {}),
    ...(emergencyInfo !== undefined ? { emergencyInfo } : {}),
    ...(emergencyDeleted ? { emergencyDeleted: true } : {}),
  };
}

export function validateDeltaPayload(delta) {
  if (!delta || typeof delta !== 'object' || Array.isArray(delta)) {
    return { ok: false, error: 'INVALID_DELTA_PAYLOAD', detail: 'Delta body must be an object' };
  }
  const upserts = delta.upserts ?? {};
  const deletes = delta.deletes ?? {};
  if (typeof upserts !== 'object' || Array.isArray(upserts)) {
    return { ok: false, error: 'INVALID_DELTA_PAYLOAD', detail: 'upserts must be an object' };
  }
  if (typeof deletes !== 'object' || Array.isArray(deletes)) {
    return { ok: false, error: 'INVALID_DELTA_PAYLOAD', detail: 'deletes must be an object' };
  }

  if (Array.isArray(upserts.transactions)) {
    for (const tx of upserts.transactions) {
      if (!tx || typeof tx !== 'object' || !tx.id) {
        return { ok: false, error: 'INVALID_DELTA_PAYLOAD', detail: 'Transaction requires an id' };
      }
      const amt = Number(tx.amount);
      const baseAmt = Number(tx.baseAmount ?? tx.amount);
      if (!Number.isFinite(amt) || amt < 0 || !Number.isFinite(baseAmt) || baseAmt < 0) {
        return {
          ok: false,
          error: 'INVALID_DELTA_PAYLOAD',
          detail: 'Transaction amounts must be finite non-negative numbers',
        };
      }
      if (typeof tx.date !== 'string' || tx.date.trim().length < 7) {
        return {
          ok: false,
          error: 'INVALID_DELTA_PAYLOAD',
          detail: 'Transaction date must be a valid ISO date string',
        };
      }
    }
  }

  if (Array.isArray(upserts.accounts)) {
    for (const acc of upserts.accounts) {
      if (!acc || typeof acc !== 'object' || !acc.id) {
        return { ok: false, error: 'INVALID_DELTA_PAYLOAD', detail: 'Account requires an id' };
      }
      if (!Number.isFinite(Number(acc.initialBalance ?? 0))) {
        return {
          ok: false,
          error: 'INVALID_DELTA_PAYLOAD',
          detail: 'Account initialBalance must be a finite number',
        };
      }
    }
  }

  return { ok: true };
}

/**
 * Enforces role-based write boundaries on incoming delta payloads.
 * Dependents may only mutate their own transactions and goals.
 */
export function guardDeltaForRole(delta, role, memberId = null) {
  if (role === 'advisor') {
    return { ok: false, statusCode: 403, error: 'ADVISOR_READ_ONLY' };
  }
  if (role !== 'dependent') {
    return { ok: true, delta };
  }
  const scopedMemberId = memberId ? String(memberId) : null;
  if (!scopedMemberId) {
    return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
  }

  if (delta.settings !== undefined || delta.emergencyInfo !== undefined || delta.emergencyDeleted) {
    return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
  }

  const upserts = delta.upserts ?? {};
  const deletes = delta.deletes ?? {};
  const allowedCols = new Set(['transactions', 'goals']);

  for (const col of Object.keys(upserts)) {
    if (!allowedCols.has(col) && Array.isArray(upserts[col]) && upserts[col].length > 0) {
      return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
    }
  }
  for (const col of Object.keys(deletes)) {
    if (!allowedCols.has(col) && Array.isArray(deletes[col]) && deletes[col].length > 0) {
      return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
    }
  }

  if (Array.isArray(upserts.transactions)) {
    for (const tx of upserts.transactions) {
      if (String(tx?.memberId ?? '') !== scopedMemberId) {
        return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
      }
    }
  }
  if (Array.isArray(upserts.goals)) {
    for (const goal of upserts.goals) {
      if (String(goal?.ownerId ?? '') !== scopedMemberId) {
        return { ok: false, statusCode: 403, error: 'DEPENDENT_SCOPE_FORBIDDEN' };
      }
    }
  }

  return { ok: true, delta, scopedMemberId };
}

/**
 * Evaluates per-entry optimistic concurrency when `existingRow.revision > baseRevision`.
 * Returns `{ applyClient: boolean, conflict: object | null }`.
 */
export function evaluateEntryConflict({
  collection,
  id,
  existingRow,
  incomingItem,
  isDelete = false,
  baseRevision = 0,
  strategy = 'lww',
  clientUpdatedAt,
  force = false,
}) {
  if (!existingRow) {
    return { applyClient: true, conflict: null };
  }
  const existingRev = Number(existingRow.revision ?? 0);
  if (baseRevision <= 0 || existingRev <= baseRevision) {
    return { applyClient: true, conflict: null };
  }

  const serverData =
    existingRow.deleted_at || existingRow.deletedAt
      ? null
      : JSON.parse(existingRow.data_json ?? existingRow.dataJson);
  const clientData = isDelete ? null : incomingItem;

  // Identical state on both sides -> idempotent no-conflict
  if (canonicalJson(serverData) === canonicalJson(clientData)) {
    return { applyClient: false, conflict: null };
  }

  if (force || strategy === 'client-wins') {
    return {
      applyClient: true,
      conflict: {
        collection,
        id,
        resolution: 'client_applied',
        serverRevision: existingRev,
        serverEntry: serverData,
        clientEntry: clientData,
      },
    };
  }

  if (strategy === 'server-wins') {
    return {
      applyClient: false,
      conflict: {
        collection,
        id,
        resolution: 'server_kept',
        serverRevision: existingRev,
        serverEntry: serverData,
        clientEntry: clientData,
      },
    };
  }

  // Default strategy: deterministic LWW by ISO timestamp.
  // Clamp client timestamps to +5s skew and default omitted timestamps to server_kept so peer edits are never silently clobbered.
  const serverTs = Date.parse(existingRow.updated_at ?? existingRow.updatedAt ?? '') || 0;
  const rawClientTs = Date.parse(clientUpdatedAt ?? '') || 0;
  const maxAllowedClientTs = Date.now() + 5_000;
  const clientTs = rawClientTs > 0 ? Math.min(rawClientTs, maxAllowedClientTs) : 0;
  const clientWins = clientTs > 0 ? clientTs >= serverTs : false;

  return {
    applyClient: clientWins,
    conflict: {
      collection,
      id,
      resolution: clientWins ? 'client_applied' : 'server_kept',
      serverRevision: existingRev,
      serverEntry: serverData,
      clientEntry: clientData,
    },
  };
}

/**
 * Sanitizes incremental changes response (`GET /api/sync/changes` or `serverChangesSinceBase`)
 * strictly according to caller role.
 */
export function sanitizeChangesForRole(changes, role, memberId = null) {
  if (!changes || (role !== 'advisor' && role !== 'dependent')) {
    return changes;
  }

  const cleanSettings = changes.settings
    ? {
        ...changes.settings,
        pinHash: undefined,
        pinSalt: undefined,
      }
    : changes.settings;

  if (role === 'advisor') {
    const { emergencyInfo: _omitted, ...rest } = changes;
    return {
      ...rest,
      ...(cleanSettings !== undefined ? { settings: cleanSettings } : {}),
    };
  }

  const scopedMemberId = memberId ? String(memberId) : '';
  const upserts = changes.upserts ?? {};
  const deletes = changes.deletes ?? {};

  return {
    ...changes,
    settings: cleanSettings,
    emergencyInfo: undefined,
    upserts: {
      transactions: (upserts.transactions ?? []).filter((t) => t.memberId === scopedMemberId),
      accounts: (upserts.accounts ?? []).filter(
        (a) => a.ownerId === scopedMemberId || a.type === 'cash'
      ),
      categories: upserts.categories ?? [],
      budgets: upserts.budgets ?? [],
      goals: (upserts.goals ?? []).filter((g) => g.ownerId === scopedMemberId),
      members: (upserts.members ?? []).filter((m) => m.id === scopedMemberId),
      recurring: [],
      debts: [],
      rules: [],
      investments: [],
      sips: [],
      policies: [],
    },
    deletes: {
      transactions: deletes.transactions ?? [],
      accounts: deletes.accounts ?? [],
      categories: deletes.categories ?? [],
      budgets: deletes.budgets ?? [],
      goals: deletes.goals ?? [],
      members: [],
      recurring: [],
      debts: [],
      rules: [],
      investments: [],
      sips: [],
      policies: [],
    },
  };
}

/**
 * Builds parameterized SQL WHERE + ORDER BY + LIMIT/OFFSET clauses for
 * server-side transaction search & pagination (`GET /api/transactions`).
 */
export function buildTransactionSearchQuery(householdId, rawParams = {}, role = 'admin', sessionMemberId = null) {
  const hhId = householdId || 'default';
  const where = ['household_id = ?', 'deleted_at IS NULL'];
  const binds = [hhId];

  if (role === 'dependent') {
    where.push('member_id = ?');
    binds.push(String(sessionMemberId || '__none__'));
  } else if (rawParams.memberId && String(rawParams.memberId).trim() && rawParams.memberId !== 'all') {
    where.push('member_id = ?');
    binds.push(String(rawParams.memberId).trim());
  }

  if (rawParams.month && /^\d{4}-\d{2}$/.test(String(rawParams.month).trim())) {
    const m = String(rawParams.month).trim();
    where.push('date >= ? AND date <= ?');
    binds.push(`${m}-01`, `${m}-31`);
  }
  if (rawParams.from && String(rawParams.from).trim()) {
    where.push('date >= ?');
    binds.push(String(rawParams.from).trim());
  }
  if (rawParams.to && String(rawParams.to).trim()) {
    where.push('date <= ?');
    binds.push(String(rawParams.to).trim());
  }
  if (rawParams.type && String(rawParams.type).trim() && rawParams.type !== 'all') {
    where.push('type = ?');
    binds.push(String(rawParams.type).trim());
  }
  if (rawParams.categoryId && String(rawParams.categoryId).trim() && rawParams.categoryId !== 'all') {
    where.push('category_id = ?');
    binds.push(String(rawParams.categoryId).trim());
  }
  if (rawParams.accountId && String(rawParams.accountId).trim() && rawParams.accountId !== 'all') {
    const acc = String(rawParams.accountId).trim();
    where.push('(account_id = ? OR to_account_id = ?)');
    binds.push(acc, acc);
  }
  if (rawParams.status && String(rawParams.status).trim() && rawParams.status !== 'all') {
    where.push('status = ?');
    binds.push(String(rawParams.status).trim());
  }
  if (rawParams.minMinor !== undefined && rawParams.minMinor !== '' && rawParams.minMinor !== null) {
    const minVal = Math.round(Number(rawParams.minMinor));
    if (Number.isFinite(minVal)) {
      where.push('base_amount_minor >= ?');
      binds.push(minVal);
    }
  }
  if (rawParams.maxMinor !== undefined && rawParams.maxMinor !== '' && rawParams.maxMinor !== null) {
    const maxVal = Math.round(Number(rawParams.maxMinor));
    if (Number.isFinite(maxVal)) {
      where.push('base_amount_minor <= ?');
      binds.push(maxVal);
    }
  }
  if (rawParams.q && String(rawParams.q).trim()) {
    const encoder = new TextEncoder();
    const rawTerm = String(rawParams.q).trim().toLowerCase();
    // Truncate to <= 40 UTF-8 bytes so multi-byte Gujarati/Hindi LIKE patterns never exceed D1's 50-byte LIKE limit
    let safeTerm = '';
    let byteCount = 0;
    for (const ch of rawTerm) {
      const chBytes = encoder.encode(ch).length;
      if (byteCount + chBytes > 40) break;
      safeTerm += ch;
      byteCount += chBytes;
    }
    const escapedTerm = safeTerm.replace(/[\\%_]/g, (m) => `\\${m}`);
    const pattern = `%${escapedTerm}%`;
    where.push(
      "(LOWER(merchant) LIKE ? ESCAPE '\\' OR LOWER(note) LIKE ? ESCAPE '\\' OR LOWER(tags_text) LIKE ? ESCAPE '\\' OR LOWER(category_id) LIKE ? ESCAPE '\\')"
    );
    binds.push(pattern, pattern, pattern, pattern);
  }

  const sortMap = {
    date_desc: 'date DESC, sort_index DESC, id DESC',
    date_asc: 'date ASC, sort_index ASC, id ASC',
    amount_desc: 'base_amount_minor DESC, date DESC, id DESC',
    amount_asc: 'base_amount_minor ASC, date DESC, id ASC',
    merchant_asc: 'LOWER(merchant) ASC, date DESC, id ASC',
  };
  const sortKey = String(rawParams.sort || 'date_desc');
  const orderBy = sortMap[sortKey] || sortMap.date_desc;

  const parsedLimit = Number(rawParams.limit ?? 50);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(1, Math.trunc(parsedLimit)), 200) : 50;
  const parsedOffset = Number(rawParams.offset ?? 0);
  const offset = Number.isFinite(parsedOffset) ? Math.max(0, Math.trunc(parsedOffset)) : 0;

  const whereSql = where.join(' AND ');
  return {
    whereSql,
    binds,
    orderBy,
    limit,
    offset,
    itemsSql: `SELECT data_json FROM ledger_transactions WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    itemsBinds: [...binds, limit, offset],
    summarySql: `SELECT
      COUNT(*) AS totalCount,
      COALESCE(SUM(CASE WHEN type = 'income' THEN base_amount_minor ELSE 0 END), 0) AS incomeMinor,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN base_amount_minor ELSE 0 END), 0) AS expenseMinor,
      COALESCE(SUM(CASE WHEN type = 'refund' THEN base_amount_minor ELSE 0 END), 0) AS refundMinor,
      COALESCE(SUM(CASE WHEN type = 'transfer' THEN base_amount_minor ELSE 0 END), 0) AS transferMinor
    FROM ledger_transactions WHERE ${whereSql}`,
  };
}

/**
 * Formats rows changed since `sinceRevision` into `{ upserts, deletes, settings?, emergencyInfo? }`.
 */
export function packChangesRows({
  sinceRevision = 0,
  currentRevision = 0,
  metaRow = null,
  household = null,
  accountRows = [],
  categoryRows = [],
  budgetRows = [],
  goalRows = [],
  transactionRows = [],
  entityRows = [],
}) {
  const upserts = {
    transactions: [],
    accounts: [],
    categories: [],
    budgets: [],
    goals: [],
    members: [],
    recurring: [],
    debts: [],
    rules: [],
    investments: [],
    sips: [],
    policies: [],
  };
  const deletes = {
    transactions: [],
    accounts: [],
    categories: [],
    budgets: [],
    goals: [],
    members: [],
    recurring: [],
    debts: [],
    rules: [],
    investments: [],
    sips: [],
    policies: [],
  };

  const pushRows = (col, rows, idField = 'id') => {
    for (const r of rows) {
      const deleted = r.deleted_at || r.deletedAt;
      if (deleted) {
        deletes[col].push(String(r[idField]));
      } else {
        upserts[col].push(JSON.parse(r.data_json ?? r.dataJson));
      }
    }
  };

  pushRows('accounts', accountRows);
  pushRows('categories', categoryRows);
  pushRows('budgets', budgetRows, 'category_id');
  pushRows('goals', goalRows);
  pushRows('transactions', transactionRows);

  for (const r of entityRows) {
    const kind = r.entity_kind ?? r.entityKind;
    if (!upserts[kind]) continue;
    if (r.deleted_at || r.deletedAt) {
      deletes[kind].push(String(r.id));
    } else {
      upserts[kind].push(JSON.parse(r.data_json ?? r.dataJson));
    }
  }

  for (const k of Object.keys(upserts)) {
    if (upserts[k].length === 0) delete upserts[k];
  }
  for (const k of Object.keys(deletes)) {
    if (deletes[k].length === 0) delete deletes[k];
  }

  const out = {
    sinceRevision: Number(sinceRevision),
    revision: Number(currentRevision),
    updatedAt: metaRow?.updated_at ?? metaRow?.updatedAt ?? null,
    upserts,
    deletes,
  };

  if (metaRow && Number(metaRow.revision ?? 0) > Number(sinceRevision)) {
    const parsedSettings = metaRow.settings_json ? JSON.parse(metaRow.settings_json) : undefined;
    if (parsedSettings && household) {
      parsedSettings.planTier = household.planTier;
      parsedSettings.trialEndsAt = household.trialEndsAt ?? undefined;
    }
    if (parsedSettings) out.settings = parsedSettings;
    if (metaRow.emergency_json) {
      out.emergencyInfo = JSON.parse(metaRow.emergency_json);
    }
  }

  return out;
}

/**
 * Applies packed `{ upserts, deletes, settings?, emergencyInfo? }` onto a client AppState immutably.
 */
export function mergeDeltaIntoState(baseState, deltaPacket) {
  if (!baseState || !deltaPacket) return baseState;
  const upserts = deltaPacket.upserts ?? {};
  const deletes = deltaPacket.deletes ?? {};

  const applyCol = (arr = [], col) => {
    const delSet = new Set((deletes[col] ?? []).map(String));
    const upsList = upserts[col] ?? [];
    if (delSet.size === 0 && upsList.length === 0) return arr;
    const upsMap = new Map(upsList.map((item) => [String(item.id), item]));
    const next = [];
    const seen = new Set();
    for (const existing of arr) {
      const id = String(existing.id);
      if (delSet.has(id)) continue;
      if (upsMap.has(id)) {
        next.push(upsMap.get(id));
        seen.add(id);
      } else {
        next.push(existing);
      }
    }
    for (const item of upsList) {
      const id = String(item.id);
      if (!seen.has(id) && !delSet.has(id)) {
        next.push(item);
      }
    }
    return next;
  };

  let nextCategories = applyCol(baseState.categories, 'categories');
  if (Array.isArray(upserts.budgets) && upserts.budgets.length > 0) {
    const bMap = new Map(upserts.budgets.map((b) => [String(b.categoryId ?? b.id), b]));
    nextCategories = nextCategories.map((cat) => {
      const b = bMap.get(String(cat.id));
      if (!b) return cat;
      return {
        ...cat,
        ...(b.budgetLimit !== undefined ? { budgetLimit: b.budgetLimit } : {}),
        ...(b.bucket !== undefined ? { bucket: b.bucket } : {}),
        ...(b.rollover !== undefined ? { rollover: Boolean(b.rollover) } : {}),
      };
    });
  }

  const next = {
    ...baseState,
    settings: deltaPacket.settings ? { ...baseState.settings, ...deltaPacket.settings } : baseState.settings,
    members: applyCol(baseState.members, 'members'),
    accounts: applyCol(baseState.accounts, 'accounts'),
    categories: nextCategories,
    transactions: applyCol(baseState.transactions, 'transactions'),
    recurring: applyCol(baseState.recurring, 'recurring'),
    goals: applyCol(baseState.goals, 'goals'),
    debts: applyCol(baseState.debts, 'debts'),
    rules: applyCol(baseState.rules, 'rules'),
    investments: applyCol(baseState.investments ?? [], 'investments'),
    sips: applyCol(baseState.sips ?? [], 'sips'),
    policies: applyCol(baseState.policies ?? [], 'policies'),
  };

  if (deltaPacket.emergencyDeleted) {
    delete next.emergencyInfo;
  } else if (deltaPacket.emergencyInfo !== undefined) {
    next.emergencyInfo = deltaPacket.emergencyInfo;
  }

  return next;
}
