import type { AppSettings, AppState, EmergencyVaultMeta, Transaction } from '../../src/types/finance';

export const NORMALIZED_SCHEMA_VERSION: number;
export const ENTITY_KINDS: string[];
export const ALL_DELTA_COLLECTIONS: string[];

export interface DeltaEntityCollections {
  transactions?: Transaction[];
  accounts?: AppState['accounts'];
  categories?: AppState['categories'];
  budgets?: Array<{
    id: string;
    categoryId: string;
    bucket?: string;
    budgetLimit?: number;
    rollover?: boolean;
    period?: string;
  }>;
  goals?: AppState['goals'];
  members?: AppState['members'];
  recurring?: AppState['recurring'];
  debts?: AppState['debts'];
  rules?: AppState['rules'];
  investments?: NonNullable<AppState['investments']>;
  sips?: NonNullable<AppState['sips']>;
  policies?: NonNullable<AppState['policies']>;
}

export type DeltaDeletesMap = Partial<Record<keyof DeltaEntityCollections, string[]>>;

export interface ComputedStateDelta {
  hasChanges: boolean;
  changeCount: number;
  upserts: DeltaEntityCollections;
  deletes: DeltaDeletesMap;
  settings?: AppSettings;
  emergencyInfo?: EmergencyVaultMeta;
  emergencyDeleted?: boolean;
}

export interface EntryConflictRecord {
  collection: string;
  id: string;
  resolution: 'client_applied' | 'server_kept';
  serverRevision: number;
  serverEntry: unknown;
  clientEntry: unknown;
}

export interface PackedChangesResponse {
  sinceRevision: number;
  revision: number;
  updatedAt: string | null;
  upserts: DeltaEntityCollections;
  deletes: DeltaDeletesMap;
  settings?: AppSettings;
  emergencyInfo?: EmergencyVaultMeta;
}

export interface TransactionSearchSummary {
  incomeMinor: number;
  expenseMinor: number;
  refundMinor: number;
  transferMinor: number;
  netMinor: number;
}

export interface TransactionSearchResult {
  items: Transaction[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  revision: number;
  summary: TransactionSearchSummary;
}

export function toMinorUnits(value: unknown): number | null;
export function fromMinorUnits(minor: unknown): number | undefined;
export function normalizeStateToRows(
  state: AppState,
  revision?: number,
  now?: string
): Record<string, unknown> | null;
export function assembleStateFromRows(input: Record<string, unknown>): AppState | null;
export function computeStateDelta(prevState: AppState | null, nextState: AppState): ComputedStateDelta;
export function validateDeltaPayload(delta: unknown): {
  ok: boolean;
  error?: string;
  detail?: string;
};
export function guardDeltaForRole(
  delta: Record<string, unknown>,
  role: string,
  memberId?: string | null
): {
  ok: boolean;
  statusCode?: number;
  error?: string;
  delta?: Record<string, unknown>;
  scopedMemberId?: string;
};
export function evaluateEntryConflict(input: Record<string, unknown>): {
  applyClient: boolean;
  conflict: EntryConflictRecord | null;
};
export function sanitizeChangesForRole(
  changes: PackedChangesResponse,
  role: string,
  memberId?: string | null
): PackedChangesResponse;
export function buildTransactionSearchQuery(
  householdId: string,
  rawParams?: Record<string, unknown>,
  role?: string,
  sessionMemberId?: string | null
): {
  whereSql: string;
  binds: unknown[];
  orderBy: string;
  limit: number;
  offset: number;
  itemsSql: string;
  itemsBinds: unknown[];
  summarySql: string;
};
export function packChangesRows(input: Record<string, unknown>): PackedChangesResponse;
export function mergeDeltaIntoState(
  baseState: AppState,
  deltaPacket: Partial<ComputedStateDelta>
): AppState;
