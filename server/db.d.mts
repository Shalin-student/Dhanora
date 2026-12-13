import type { ActivityEntry, AppState } from '../src/types/finance';
import type {
  ComputedStateDelta,
  EntryConflictRecord,
  PackedChangesResponse,
  TransactionSearchResult,
} from './edge/ledgerSyncCore.mjs';

export interface HouseholdRecord {
  id: string;
  name: string;
  planTier: string;
  planStatus: string;
  billingCycle: string;
  trialEndsAt: string | null;
  planExpiresAt: string | null;
  billingProvider: string | null;
  createdAt: string;
}

export interface AuthSessionPayload {
  token: string;
  userId: string;
  householdId: string;
  householdName: string;
  name: string;
  email: string;
  role: string;
  memberId: string;
  avatar: string;
  planTier: string;
  planStatus: string;
  trialEndsAt?: string;
  planExpiresAt?: string;
  isDemo: boolean;
}

export interface UpsertGoogleUserInput {
  email: string;
  name?: string;
  googleSub: string;
  avatarUrl?: string;
  inviteCode?: string;
  emailVerified: boolean;
}

export interface UpsertGoogleUserResult {
  userId: string;
  householdId: string;
  role: string;
  memberId: string;
  name: string;
  email: string;
  avatar: string;
  isNewUser: boolean;
}

export interface PendingOrderRecord {
  orderId: string;
  householdId: string;
  provider: string;
  planTier: string;
  billingCycle: string;
  currency: string;
  amountMinor: number;
}

export interface AdvisorGrantRecord {
  id: string;
  householdId: string;
  advisorUserId: string;
  advisorEmail: string;
  advisorName: string;
  grantedByUserId?: string | null;
  status: string;
  grantedAt: string;
  revokedAt?: string | null;
}

export interface AdvisorClientRecord {
  grantId: string;
  householdId: string;
  householdName: string;
  planTier: string;
  status: string;
  grantedAt: string;
  lastSyncedAt?: string | null;
}

export interface SupportCaseRecord {
  id: string;
  refCode: string;
  category: string;
  messageRedacted: string;
  appVersion?: string | null;
  pagePath?: string | null;
  status: string;
  operatorNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface InviteRecord {
  code: string;
  householdId: string;
  role: string;
  invitedEmail: string | null;
  createdByUserId?: string | null;
  expiresAt: string;
  usedAt?: string | null;
  householdName?: string;
  valid?: boolean;
  expired?: boolean;
}

export interface MigrationRecord {
  version: number;
  name: string;
  appliedAt: string;
}

export interface SyncDatabase {
  getAppliedMigrations: () => MigrationRecord[];
  getHousehold: (householdId: string) => HouseholdRecord | null;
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
  ) => HouseholdRecord | null;
  recordInvoice: (invoice: Record<string, unknown>) => string;
  recordInvoiceOutcome: (invoice: Record<string, unknown>) => string;
  refundHouseholdPayment: (
    householdId: string,
    invoiceId?: string | null,
    options?: {
      maxWindowDays?: number;
      skipWindowCheck?: boolean;
      targetStatus?: string;
      dryRun?: boolean;
    }
  ) => {
    ok: boolean;
    alreadyRefunded?: boolean;
    refundedInvoiceId?: string;
    status?: string;
    invoice?: Record<string, unknown>;
    household?: HouseholdRecord | null;
    error?: string;
  };
  listInvoices: (householdId: string) => Array<Record<string, unknown>>;
  savePendingOrder: (order: PendingOrderRecord) => void;
  getPendingOrder: (orderId: string) => PendingOrderRecord | null;
  getHouseholdRevisionMeta: (householdId?: string) => {
    revision: number;
    updatedAt: string | null;
    updatedBy: { memberId: string; memberName: string } | null;
  };
  getSnapshot: (householdId?: string) => {
    revision: number;
    state: AppState | null;
    updatedAt: string | null;
    updatedBy?: { memberId: string; memberName: string } | null;
    activity: ActivityEntry[];
    household?: HouseholdRecord | null;
  };
  updateSnapshot: (input: {
    householdId?: string;
    baseRevision: number;
    state: AppState;
    actor?: { memberId?: string; memberName?: string; memberAvatar?: string };
    auditEntry?: { action?: string; summary?: string; entityType?: string };
    force?: boolean;
  }) =>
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
      };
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
  }) => {
    ok: true;
    revision: number;
    updatedAt: string;
    appliedCount: number;
    conflicts: EntryConflictRecord[];
    serverChanges: PackedChangesResponse;
    activity: ActivityEntry[];
  };
  getChangesSince: (
    householdId?: string,
    sinceRevision?: number
  ) => PackedChangesResponse & { ok: true; activity: ActivityEntry[] };
  searchTransactions: (
    householdId?: string,
    params?: Record<string, unknown>,
    role?: string,
    sessionMemberId?: string | null
  ) => TransactionSearchResult & { ok: true };
  saveReceipt: (
    receipt: Record<string, unknown>,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => void;
  getReceipt: (
    id: string,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Record<string, unknown> | null;
  listReceiptsMeta: (
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => Array<Record<string, unknown>>;
  deleteReceipt: (
    id: string,
    householdId?: string,
    scope?: { role?: string; memberId?: string | null } | null
  ) => void;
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
  }) =>
    | { exists: true; invalidInvite?: undefined; session?: undefined }
    | { invalidInvite: true; exists?: undefined; session?: undefined }
    | { exists: false; invalidInvite?: undefined; session: AuthSessionPayload };
  verifyUserLogin: (email: string, password: string) => AuthSessionPayload | null;
  rotateUserPassword: (
    userId: string,
    currentPassword: string,
    nextPassword: string
  ) => { ok: true } | { ok: false; error: string };
  createPasswordResetToken: (
    email: string,
    ttlMinutes?: number
  ) => { token: string; email: string; name: string; expiresAt: string } | null;
  consumePasswordResetToken: (input: {
    token: string;
    newPassword: string;
  }) => { ok: true } | { ok: false; error: string };
  upsertGoogleUser: (input: UpsertGoogleUserInput) => UpsertGoogleUserResult;
  saveFeedback: (input: Record<string, unknown>) => { id: string; createdAt: string };
  listFeedback: (householdId: string) => Array<Record<string, unknown>>;
  createSession: (input: {
    userId: string;
    householdId: string;
    role: string;
    ttlDays?: number;
  }) => { token: string; expiresAt: string };
  getSessionByToken: (rawToken: string) => Record<string, unknown> | null;
  deleteSessionByToken: (rawToken: string) => void;
  createInvite: (input: {
    householdId: string;
    role: string;
    invitedEmail?: string | null;
    createdByUserId: string;
    ttlHours?: number;
  }) => InviteRecord;
  getInviteByCode: (code: string) => InviteRecord | null;
  listInvites: (householdId: string) => Array<Record<string, unknown>>;
  acceptInvite: (input: {
    code: string;
    user: { userId: string; email: string; name: string };
    rawToken?: string;
  }) => Record<string, unknown>;
  grantAdvisorAccess: (input: {
    householdId: string;
    advisorUserId: string;
    advisorEmail: string;
    advisorName: string;
    grantedByUserId?: string | null;
  }) => AdvisorGrantRecord;
  hasActiveAdvisorGrant: (householdId: string, advisorUserId: string) => boolean;
  listAdvisorClients: (advisorUserId: string) => AdvisorClientRecord[];
  listHouseholdAdvisorGrants: (householdId: string) => AdvisorGrantRecord[];
  revokeAdvisorGrant: (
    householdId: string,
    grantId: string,
    revokedByUserId?: string | null
  ) => { ok: boolean; grantId: string; revokedAt: string };
  switchAdvisorSessionHousehold: (
    rawToken: string,
    targetHouseholdId: string,
    advisorUserId: string
  ) => { ok: true; session: Record<string, unknown> } | { ok: false; error: string };
  createSupportCase: (input: {
    householdId?: string | null;
    userId?: string | null;
    category: string;
    message: string;
    appVersion?: string | null;
    pagePath?: string | null;
  }) => SupportCaseRecord;
  listSupportCases: (statusFilter?: string | null) => SupportCaseRecord[];
  updateSupportCase: (
    caseId: string,
    input: { status?: string; operatorNote?: string; actor?: string }
  ) => SupportCaseRecord | null;
  deleteHouseholdCascade: (householdId: string) => boolean;
  close: () => void;
}

export function createSyncDatabase(dbPath: string): SyncDatabase;
