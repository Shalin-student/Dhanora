/**
 * Zero-dependency typed SWR query & mutation cache with in-flight request
 * deduplication, TTL staleness, prefix invalidation, optimistic rollbacks,
 * and bounded LRU eviction.
 */

export interface CacheEntry<T = unknown> {
  key: string;
  data?: T;
  error?: Error | null;
  updatedAt: number;
  staleAt: number;
  expiresAt: number;
  isFetching: boolean;
}

export interface FetchQueryOptions {
  staleTimeMs?: number;
  gcTimeMs?: number;
  forceRefresh?: boolean;
}

type CacheListener = () => void;

export class QueryCache {
  private entries = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private listeners = new Map<string, Set<CacheListener>>();
  private globalListeners = new Set<CacheListener>();
  private readonly maxEntries: number;

  constructor(maxEntries = 250) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  getSnapshot<T>(key: string): CacheEntry<T> | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now() && !entry.isFetching) {
      this.entries.delete(key);
      return undefined;
    }
    return entry as CacheEntry<T>;
  }

  setData<T>(
    key: string,
    data: T,
    opts: { staleTimeMs?: number; gcTimeMs?: number } = {}
  ): CacheEntry<T> {
    const now = Date.now();
    const staleTimeMs = opts.staleTimeMs ?? 30_000;
    const gcTimeMs = Math.max(staleTimeMs, opts.gcTimeMs ?? 5 * 60_000);
    const next: CacheEntry<T> = {
      key,
      data,
      error: null,
      updatedAt: now,
      staleAt: now + staleTimeMs,
      expiresAt: now + gcTimeMs,
      isFetching: false,
    };
    // Refresh insertion order for LRU eviction
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    this.entries.set(key, next as CacheEntry<unknown>);
    this.evictOverflow();
    this.notify(key);
    return next;
  }

  async fetchQuery<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: FetchQueryOptions = {}
  ): Promise<T> {
    const staleTimeMs = options.staleTimeMs ?? 30_000;
    const gcTimeMs = Math.max(staleTimeMs, options.gcTimeMs ?? 5 * 60_000);
    const now = Date.now();
    const existing = this.getSnapshot<T>(key);

    if (
      !options.forceRefresh &&
      existing &&
      existing.data !== undefined &&
      existing.staleAt > now &&
      !existing.error
    ) {
      return existing.data;
    }

    const activePromise = this.inflight.get(key);
    if (activePromise) {
      return activePromise as Promise<T>;
    }

    const pendingEntry: CacheEntry<unknown> = {
      key,
      data: existing?.data,
      error: existing?.error ?? null,
      updatedAt: existing?.updatedAt ?? 0,
      staleAt: existing?.staleAt ?? 0,
      expiresAt: now + gcTimeMs,
      isFetching: true,
    };
    this.entries.set(key, pendingEntry);
    this.notify(key);

    const req = (async () => {
      try {
        const result = await fetcher();
        this.setData(key, result, { staleTimeMs, gcTimeMs });
        return result;
      } catch (err) {
        const normalizedErr = err instanceof Error ? err : new Error(String(err));
        const cur = this.entries.get(key);
        this.entries.set(key, {
          key,
          data: cur?.data,
          error: normalizedErr,
          updatedAt: cur?.updatedAt ?? Date.now(),
          staleAt: 0,
          expiresAt: Date.now() + gcTimeMs,
          isFetching: false,
        });
        this.notify(key);
        throw normalizedErr;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, req);
    return req;
  }

  async mutateOptimistic<T, R>({
    key,
    optimisticData,
    mutationFn,
    staleTimeMs = 30_000,
  }: {
    key: string;
    optimisticData: T | ((prev: T | undefined) => T);
    mutationFn: () => Promise<R>;
    staleTimeMs?: number;
  }): Promise<R> {
    const previous = this.getSnapshot<T>(key)?.data;
    const hadPrevious = this.entries.has(key);
    const nextOptimistic =
      typeof optimisticData === 'function'
        ? (optimisticData as (prev: T | undefined) => T)(previous)
        : optimisticData;

    this.setData<T>(key, nextOptimistic, { staleTimeMs });
    try {
      const res = await mutationFn();
      this.invalidate(key);
      return res;
    } catch (err) {
      if (hadPrevious && previous !== undefined) {
        this.setData<T>(key, previous, { staleTimeMs });
      } else {
        this.entries.delete(key);
        this.notify(key);
      }
      throw err;
    }
  }

  invalidate(keyOrPrefix?: string | ((key: string) => boolean)): number {
    let count = 0;
    for (const [k, entry] of this.entries.entries()) {
      const matches =
        keyOrPrefix === undefined
          ? true
          : typeof keyOrPrefix === 'function'
            ? keyOrPrefix(k)
            : k === keyOrPrefix || k.startsWith(keyOrPrefix);
      if (matches) {
        entry.staleAt = 0;
        count += 1;
        this.notify(k);
      }
    }
    return count;
  }

  clear(): void {
    const keys = Array.from(this.entries.keys());
    this.entries.clear();
    this.inflight.clear();
    for (const k of keys) {
      this.notify(k);
    }
  }

  size(): number {
    return this.entries.size;
  }

  subscribe(key: string, listener: CacheListener): () => void {
    let bucket = this.listeners.get(key);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(key, bucket);
    }
    bucket.add(listener);
    return () => {
      bucket?.delete(listener);
      if (bucket && bucket.size === 0) {
        this.listeners.delete(key);
      }
    };
  }

  subscribeAll(listener: CacheListener): () => void {
    this.globalListeners.add(listener);
    return () => {
      this.globalListeners.delete(listener);
    };
  }

  private evictOverflow(): void {
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      if (this.entries.get(oldestKey)?.isFetching) break;
      this.entries.delete(oldestKey);
    }
  }

  private notify(key: string): void {
    const bucket = this.listeners.get(key);
    if (bucket) {
      for (const fn of bucket) fn();
    }
    for (const fn of this.globalListeners) fn();
  }
}

export const defaultQueryCache = new QueryCache(250);
