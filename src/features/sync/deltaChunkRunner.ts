import type { ActivityEntityType } from '../../types/finance';
import {
  pushServerDelta,
  type ComputedStateDelta,
  type EntryConflictRecord,
  type PackedChangesResponse,
  type PushDeltaResponse,
  type SyncClientConfig,
} from '../../storage/syncClient';

export interface DeltaChunkRunResult {
  ok: boolean;
  revision: number;
  updatedAt: string | null;
  committedChunks: number;
  totalChunks: number;
  failedChunkIndex?: number;
  error?: string;
  conflicts: EntryConflictRecord[];
  serverChanges: PackedChangesResponse;
  activity: PushDeltaResponse['activity'];
}

export function splitDeltaIntoChunks(
  fullDelta: Partial<ComputedStateDelta>,
  maxItemsPerChunk = 80
): Array<Partial<ComputedStateDelta>> {
  const safeMax = Math.max(1, Math.trunc(maxItemsPerChunk));
  const chunks: Array<Partial<ComputedStateDelta>> = [];
  let curUpserts: Record<string, unknown[]> = {};
  let curDeletes: Record<string, string[]> = {};
  let count = 0;

  const flush = () => {
    if (count > 0) {
      chunks.push({ upserts: curUpserts, deletes: curDeletes });
      curUpserts = {};
      curDeletes = {};
      count = 0;
    }
  };

  for (const [col, items] of Object.entries(fullDelta.upserts ?? {})) {
    for (const item of items ?? []) {
      if (!curUpserts[col]) curUpserts[col] = [];
      curUpserts[col].push(item);
      count += 1;
      if (count >= safeMax) flush();
    }
  }

  for (const [col, ids] of Object.entries(fullDelta.deletes ?? {})) {
    for (const id of ids ?? []) {
      if (!curDeletes[col]) curDeletes[col] = [];
      curDeletes[col].push(id);
      count += 1;
      if (count >= safeMax) flush();
    }
  }
  flush();

  if (
    fullDelta.settings !== undefined ||
    fullDelta.emergencyInfo !== undefined ||
    fullDelta.emergencyDeleted
  ) {
    const tail = chunks[chunks.length - 1] ?? { upserts: {}, deletes: {} };
    if (chunks.length === 0) chunks.push(tail);
    if (fullDelta.settings !== undefined) tail.settings = fullDelta.settings;
    if (fullDelta.emergencyInfo !== undefined) tail.emergencyInfo = fullDelta.emergencyInfo;
    if (fullDelta.emergencyDeleted) tail.emergencyDeleted = true;
  }

  return chunks;
}

function mergePackedServerChanges(
  acc: PackedChangesResponse,
  incoming?: PackedChangesResponse
): PackedChangesResponse {
  if (!incoming) return acc;
  const nextUpserts: Record<string, unknown[]> = { ...(acc.upserts ?? {}) };
  for (const [col, list] of Object.entries(incoming.upserts ?? {})) {
    if (Array.isArray(list) && list.length > 0) {
      nextUpserts[col] = [...(nextUpserts[col] ?? []), ...list];
    }
  }
  const nextDeletes: Record<string, string[]> = { ...(acc.deletes ?? {}) };
  for (const [col, list] of Object.entries(incoming.deletes ?? {})) {
    if (Array.isArray(list) && list.length > 0) {
      nextDeletes[col] = Array.from(new Set([...(nextDeletes[col] ?? []), ...list]));
    }
  }
  return {
    sinceRevision: acc.sinceRevision,
    revision: Math.max(acc.revision, incoming.revision ?? acc.revision),
    updatedAt: incoming.updatedAt ?? acc.updatedAt,
    upserts: nextUpserts,
    deletes: nextDeletes,
    ...(incoming.settings !== undefined
      ? { settings: incoming.settings }
      : acc.settings !== undefined
        ? { settings: acc.settings }
        : {}),
    ...(incoming.emergencyInfo !== undefined
      ? { emergencyInfo: incoming.emergencyInfo }
      : acc.emergencyInfo !== undefined
        ? { emergencyInfo: acc.emergencyInfo }
        : {}),
  };
}

export async function pushDeltaChunksWithRetry(options: {
  config: SyncClientConfig;
  fullDelta: Partial<ComputedStateDelta>;
  initialRevision: number;
  strategy?: 'lww' | 'client-wins' | 'server-wins';
  actor?: { memberId: string; memberName: string; memberAvatar: string };
  auditEntry?: { action: string; summary: string; entityType: ActivityEntityType };
  clientId?: string;
  maxItemsPerChunk?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  pushFn?: typeof pushServerDelta;
  sleepFn?: (ms: number) => Promise<void>;
}): Promise<DeltaChunkRunResult> {
  const {
    config,
    fullDelta,
    initialRevision,
    strategy = 'lww',
    actor,
    auditEntry,
    clientId,
    maxItemsPerChunk = 80,
    maxRetries = 3,
    baseBackoffMs = 250,
    pushFn = pushServerDelta,
    sleepFn = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  } = options;

  const chunks = splitDeltaIntoChunks(fullDelta, maxItemsPerChunk);
  let runningRevision = initialRevision;
  let updatedAt: string | null = null;
  let latestActivity: PushDeltaResponse['activity'] = [];
  const allConflicts: EntryConflictRecord[] = [];
  let mergedServerChanges: PackedChangesResponse = {
    sinceRevision: initialRevision,
    revision: initialRevision,
    updatedAt: null,
    upserts: {},
    deletes: {},
  };

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunk = chunks[idx];
    let chunkSucceeded = false;
    let lastError = 'SYNC_CHUNK_FAILED';

    for (let attempt = 1; attempt <= Math.max(1, maxRetries); attempt += 1) {
      const resp = await pushFn(config, {
        baseRevision: runningRevision,
        delta: chunk,
        strategy,
        // Intentionally omit blanket clientUpdatedAt="now" so server LWW compares each item's own updatedAt
        actor,
        auditEntry: idx === chunks.length - 1 ? auditEntry : undefined,
        clientId,
      });

      if (resp?.ok) {
        runningRevision = resp.revision;
        updatedAt = resp.updatedAt ?? updatedAt;
        latestActivity = resp.activity ?? latestActivity;
        if (Array.isArray(resp.conflicts) && resp.conflicts.length > 0) {
          allConflicts.push(...resp.conflicts);
        }
        mergedServerChanges = mergePackedServerChanges(mergedServerChanges, resp.serverChanges);
        chunkSucceeded = true;
        break;
      }

      lastError = resp?.error || 'SYNC_CHUNK_FAILED';
      // Do not retry deterministic authorization or payload-validation errors
      if (
        lastError === 'ADVISOR_READ_ONLY' ||
        lastError === 'DEPENDENT_SCOPE_FORBIDDEN' ||
        lastError === 'GRANT_REVOKED' ||
        lastError === 'AUTH_REQUIRED'
      ) {
        break;
      }

      if (attempt < maxRetries && baseBackoffMs > 0) {
        await sleepFn(baseBackoffMs * 2 ** (attempt - 1));
      }
    }

    if (!chunkSucceeded) {
      return {
        ok: false,
        revision: runningRevision,
        updatedAt,
        committedChunks: idx,
        totalChunks: chunks.length,
        failedChunkIndex: idx,
        error: lastError,
        conflicts: allConflicts,
        serverChanges: mergedServerChanges,
        activity: latestActivity,
      };
    }
  }

  return {
    ok: true,
    revision: runningRevision,
    updatedAt,
    committedChunks: chunks.length,
    totalChunks: chunks.length,
    conflicts: allConflicts,
    serverChanges: mergedServerChanges,
    activity: latestActivity,
  };
}
