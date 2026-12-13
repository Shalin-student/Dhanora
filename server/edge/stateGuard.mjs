/**
 * Shared state validation and strict role-based isolation helpers
 * used identically by Cloudflare Pages Functions (D1) and Node SQLite server.
 */

export function validateStatePayload(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'State must be an object' };
  }
  if (!Array.isArray(state.transactions)) {
    return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'transactions must be an array' };
  }
  if (!Array.isArray(state.accounts)) {
    return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'accounts must be an array' };
  }
  if (!Array.isArray(state.categories)) {
    return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'categories must be an array' };
  }
  if (!Array.isArray(state.members)) {
    return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'members must be an array' };
  }

  for (const tx of state.transactions) {
    if (!tx || typeof tx !== 'object') {
      return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'Invalid transaction entry' };
    }
    const amt = Number(tx.amount);
    const baseAmt = Number(tx.baseAmount);
    if (!Number.isFinite(amt) || amt < 0 || !Number.isFinite(baseAmt) || baseAmt < 0) {
      return {
        ok: false,
        error: 'INVALID_STATE_PAYLOAD',
        detail: 'Transaction amounts must be finite non-negative numbers',
      };
    }
    if (typeof tx.date !== 'string' || tx.date.trim().length < 7) {
      return {
        ok: false,
        error: 'INVALID_STATE_PAYLOAD',
        detail: 'Transaction date must be a valid ISO date string',
      };
    }
  }

  for (const acc of state.accounts) {
    if (!acc || typeof acc !== 'object') {
      return { ok: false, error: 'INVALID_STATE_PAYLOAD', detail: 'Invalid account entry' };
    }
    const bal = Number(acc.initialBalance ?? 0);
    if (!Number.isFinite(bal)) {
      return {
        ok: false,
        error: 'INVALID_STATE_PAYLOAD',
        detail: 'Account initialBalance must be a finite number',
      };
    }
  }

  return { ok: true };
}

export function sanitizeStateForRole(state, role, memberId = null) {
  if (!state || typeof state !== 'object') return state;
  if (role !== 'advisor' && role !== 'dependent') return state;

  const { emergencyInfo: _strippedEmergency, settings, ...rest } = state;
  const cleanSettings = settings
    ? {
        ...settings,
        pinHash: undefined,
        pinSalt: undefined,
      }
    : settings;

  if (role === 'advisor') {
    return {
      ...rest,
      settings: cleanSettings,
    };
  }

  // Strict server-side scoping for dependent sessions:
  // never send parents' transactions, accounts, investments, debts, policies, recurring bills, or rules over the wire.
  const scopedMemberId = memberId ? String(memberId) : null;
  const transactions = Array.isArray(rest.transactions)
    ? scopedMemberId
      ? rest.transactions.filter((tx) => tx && tx.memberId === scopedMemberId)
      : []
    : [];
  const accounts = Array.isArray(rest.accounts)
    ? scopedMemberId
      ? rest.accounts.filter((acc) => acc && (acc.ownerId === scopedMemberId || acc.type === 'cash'))
      : []
    : [];
  const goals = Array.isArray(rest.goals)
    ? scopedMemberId
      ? rest.goals.filter((g) => g && g.ownerId === scopedMemberId)
      : []
    : [];
  const members = Array.isArray(rest.members)
    ? scopedMemberId
      ? rest.members.filter((m) => m && m.id === scopedMemberId)
      : []
    : [];

  return {
    ...rest,
    settings: cleanSettings,
    members,
    accounts,
    transactions,
    goals,
    investments: [],
    debts: [],
    sips: [],
    policies: [],
    recurring: [],
    rules: [],
  };
}

export function mergeDependentStateUpdate(existingState, incomingState, memberId) {
  if (!existingState || typeof existingState !== 'object') return incomingState;
  const scopedMemberId = memberId ? String(memberId) : null;
  if (!scopedMemberId) return existingState;

  const allowedAccountIds = new Set(
    (Array.isArray(existingState.accounts) ? existingState.accounts : [])
      .filter((acc) => acc && (acc.ownerId === scopedMemberId || acc.type === 'cash'))
      .map((acc) => String(acc.id))
  );

  const existingTx = Array.isArray(existingState.transactions) ? existingState.transactions : [];
  const incomingTx = Array.isArray(incomingState?.transactions) ? incomingState.transactions : [];
  const preservedParentTx = existingTx.filter((tx) => tx && tx.memberId !== scopedMemberId);
  const dependentOwnedTx = incomingTx
    .filter((tx) => {
      if (!tx || tx.memberId !== scopedMemberId) return false;
      if (allowedAccountIds.size > 0) {
        if (tx.accountId && !allowedAccountIds.has(String(tx.accountId))) return false;
        if (tx.toAccountId && !allowedAccountIds.has(String(tx.toAccountId))) return false;
      }
      return true;
    })
    .map((tx) => ({ ...tx, memberId: scopedMemberId }));

  const existingGoals = Array.isArray(existingState.goals) ? existingState.goals : [];
  const incomingGoals = Array.isArray(incomingState?.goals) ? incomingState.goals : [];
  const preservedParentGoals = existingGoals.filter((g) => g && g.ownerId !== scopedMemberId);
  const existingNonOwnedGoalIds = new Set(preservedParentGoals.map((g) => String(g.id)));
  const dependentOwnedGoals = incomingGoals
    .filter(
      (g) => g && g.ownerId === scopedMemberId && !existingNonOwnedGoalIds.has(String(g.id))
    )
    .map((g) => ({ ...g, ownerId: scopedMemberId }));

  return {
    ...existingState,
    transactions: [...dependentOwnedTx, ...preservedParentTx],
    goals: [...preservedParentGoals, ...dependentOwnedGoals],
  };
}
