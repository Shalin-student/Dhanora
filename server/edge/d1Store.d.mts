import type { ActivityEntry, AppState } from '../../src/types/finance';
import type {
  AdvisorClientRecord,
  AdvisorGrantRecord,
  AuthSessionPayload,
  HouseholdRecord,
  InviteRecord,
  MigrationRecord,
  PendingOrderRecord,
  SupportCaseRecord,
  UpsertGoogleUserInput,
  UpsertGoogleUserResult,
} from '../db.mjs';
import type {
  ComputedStateDelta,
  EntryConflictRecord,
  PackedChangesResponse,
  TransactionSearchResult,
} from './ledgerSyncCore.mjs';

export interface D1Store {
  getAppliedMigrations: () => Promise<MigrationRecord[]>;
  getHousehold: (householdId: string) => Promise<HouseholdRecord | null>;
  updateHouseholdBilling: (
    householdId: string,
    patch: Partial<{
      planTier: string;
      planStatus: string;
      billingCycle: string;
      trialEndsAt: string | null;
      planExpiresAt: string | null;
      billingProvider: string | null;
    }>
  ) => Promise<HouseholdRecord | null>;
  recordInvoice: (invoice: Record<string, unknown>) => Promise<string>;
  recordInvoiceOutcome: (invoice: Record<string, unknown>) => Promise<string>;
  refundHouseholdPayment: (
    householdId: string,
    invoiceId?: string | null,
    options?: {
      maxWindowDays?: number;
      skipWindowCheck?: boolean;
      targetStatus?: string;
      dryRun?: boolean;
    }
  ) => Promise<{
    ok: boolean;
    alreadyRefunded?: boolean;
    refundedInvoiceId?: string;
    status?: string;
    invoice?: Record<string, unknown>;
    household?: HouseholdRecord | null;
    error?: string;
  }>;
  listInvoices: (householdId: string) => Promise<Array<Record<string, unknown>>>;
  savePendingOrder: (order: PendingOrderRecord) => Promise<void>;
  getPendingOrder: (orderId: string) => Promise<PendingOrderRecord | null>;
  getHouseholdRevisionMeta: (householdId?: string) => Promise<{
    revision: number;
    updatedAt: string | null;
    updatedBy: { memberId: string; memberName: string } | null;
  }>;
  getSnapshot: (householdId?: string) => Promise<{
    revision: number;
    state: AppState | null;
    updatedAt: string | null;
    updatedBy?: { memberId: string; memberName: string } | null;
    activity: ActivityEntry[];
    household?: HouseholdRecord | null;
  }>;
  updateSnapshot: (input: {
    householdId?: string;
    baseRevision: number;
    state: AppState;
    actor?: { memberId?: string; memberName?: string; memberAvatar?: string };
    auditEntry?: { action?: string; summary?: string; entityType?: string };
    force?: boolean;
  }) => Promise<
    | {
        conflict: true;
        snapshot: {
          revision: number;
          state: AppState | null;
          updatedAt: string | null;
          activity: ActivityEntry[];
        };
      }
    | {
        conflict: false;
        revision: number;
        updatedAt: string;
        activity: ActivityEntry[];
      }
  >;
  applyDeltaSync: (input: {
    householdId?: string;
    baseRevision?: number;
    delta: Partial<ComputedStateDelta> | Record<string, unknown>;
    strategy?: 'lww' | 'client-wins' | 'server-wins';
    clientUpdatedAt?: string;
    actor?: { memberId?: string; memberName?: string; memberAvatar?: string };
    auditEntry?: { action?: string; summary?: string; entityType?: string };
    force?: boolean;
    role?: string;
    scopedMemberId?: string | null;
  }) => Promise<{
    ok: true;
    revision: number;
    updatedAt: string;
    appliedCount: number;
    conflicts: EntryConflictRecord[];
    serverChanges: PackedChangesResponse;
    activity: ActivityEntry[];
  }>;
  getChangesSince: (
    householdId?: string,
    sinceRevision?: number
  ) => Promise<PackedChangesResponse & { ok: true; activity: ActivityEntry[] }>;
  searchTransactions: (
    householdId?: string,
    params?: Record<string, unknown>,
    role?: string,
    sessionMemberId?: string | null
  ) => Promise<TransactionSearchResult & { ok: true }>;
  saveReceipt: (
    receipt: Record<string, unknown>,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Promise<void>;
  getReceipt: (
    id: string,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Promise<Record<string, unknown> | null>;
  listReceiptsMeta: (
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Promise<Array<Record<string, unknown>>>;
  deleteReceipt: (
    id: string,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Promise<void>;
  createUser: (input: {
    name: string;
    email: string;
    password: string;
    role: string;
    memberId: string;
    avatar: string;
    householdName?: string;
    planTier?: string;
    inviteCode?: string;
  }) => Promise<
    | { exists: true; invalidInvite?: undefined; session?: undefined }
    | { invalidInvite: true; exists?: undefined; session?: undefined }
    | { exists: false; invalidInvite?: undefined; session: AuthSessionPayload }
  >;
  verifyUserLogin: (email: string, password: string) => Promise<AuthSessionPayload | null>;
  rotateUserPassword: (
    userId: string,
    currentPassword: string,
    nextPassword: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  createPasswordResetToken: (
    email: string,
    ttlMinutes?: number
  ) => Promise<{ token: string; email: string; name: string; expiresAt: string } | null>;
  consumePasswordResetToken: (input: {
    token: string;
    newPassword: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  upsertGoogleUser: (input: UpsertGoogleUserInput) => Promise<UpsertGoogleUserResult>;
  saveFeedback: (input: Record<string, unknown>) => Promise<{ id: string; createdAt: string }>;
  listFeedback: (householdId: string) => Promise<Array<Record<string, unknown>>>;
  createSession: (input: {
    userId: string;
    householdId: string;
    role: string;
    ttlDays?: number;
  }) => Promise<{ token: string; expiresAt: string }>;
  getSessionByToken: (rawToken: string) => Promise<Record<string, unknown> | null>;
  deleteSessionByToken: (rawToken: string) => Promise<void>;
  createInvite: (input: {
    householdId: string;
    role: string;
    invitedEmail?: string | null;
    createdByUserId: string;
    ttlHours?: number;
  }) => Promise<InviteRecord>;
  getInviteByCode: (code: string) => Promise<InviteRecord | null>;
  listInvites: (householdId: string) => Promise<Array<Record<string, unknown>>>;
  acceptInvite: (input: {
    code: string;
    user: { userId: string; email: string; name: string };
    rawToken?: string;
  }) => Promise<Record<string, unknown>>;
  grantAdvisorAccess: (input: {
    householdId: string;
    advisorUserId: string;
    advisorEmail: string;
    advisorName: string;
    grantedByUserId?: string | null;
  }) => Promise<AdvisorGrantRecord>;
  hasActiveAdvisorGrant: (householdId: string, advisorUserId: string) => Promise<boolean>;
  listAdvisorClients: (advisorUserId: string) => Promise<AdvisorClientRecord[]>;
  listHouseholdAdvisorGrants: (householdId: string) => Promise<AdvisorGrantRecord[]>;
  revokeAdvisorGrant: (
    householdId: string,
    grantId: string,
    revokedByUserId?: string | null
  ) => Promise<{ ok: boolean; grantId: string; revokedAt: string }>;
  switchAdvisorSessionHousehold: (
    rawToken: string,
    targetHouseholdId: string,
    advisorUserId: string
  ) => Promise<{ ok: true; session: Record<string, unknown> } | { ok: false; error: string }>;
  createSupportCase: (input: {
    householdId?: string | null;
    userId?: string | null;
    category: string;
    message: string;
    appVersion?: string | null;
    pagePath?: string | null;
  }) => Promise<SupportCaseRecord>;
  listSupportCases: (statusFilter?: string | null) => Promise<SupportCaseRecord[]>;
  updateSupportCase: (
    caseId: string,
    input: { status?: string; operatorNote?: string; actor?: string }
  ) => Promise<SupportCaseRecord | null>;
  deleteHouseholdCascade: (householdId: string) => Promise<boolean>;
}

export function ensureD1Schema(db: unknown, options?: { force?: boolean }): Promise<void>;
export function createD1Store(db: unknown): D1Store;
