import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultQueryCache, type QueryCache } from './queryCache';

export interface UseQueryOptions<T> {
  key: string;
  queryFn: () => Promise<T>;
  staleTimeMs?: number;
  gcTimeMs?: number;
  enabled?: boolean;
  cache?: QueryCache;
}

export interface UseQueryResult<T> {
  data: T | undefined;
  error: Error | null;
  isLoading: boolean;
  isValidating: boolean;
  isStale: boolean;
  refetch: () => Promise<T | undefined>;
  mutate: (next: T) => void;
}

export function useQuery<T>({
  key,
  queryFn,
  staleTimeMs = 30_000,
  gcTimeMs = 5 * 60_000,
  enabled = true,
  cache = defaultQueryCache,
}: UseQueryOptions<T>): UseQueryResult<T> {
  const queryFnRef = useRef(queryFn);
  queryFnRef.current = queryFn;

  const [, bumpRender] = useState(0);

  useEffect(() => {
    return cache.subscribe(key, () => {
      bumpRender((n) => n + 1);
    });
  }, [cache, key]);

  const snap = cache.getSnapshot<T>(key);
  const isStale = !snap || snap.staleAt <= Date.now();

  useEffect(() => {
    if (!enabled) return;
    const current = cache.getSnapshot<T>(key);
    if (!current || current.staleAt <= Date.now()) {
      void cache
        .fetchQuery<T>(key, () => queryFnRef.current(), { staleTimeMs, gcTimeMs })
        .catch(() => {});
    }
  }, [cache, enabled, gcTimeMs, key, staleTimeMs]);

  const refetch = useCallback(async () => {
    if (!enabled) return cache.getSnapshot<T>(key)?.data;
    try {
      return await cache.fetchQuery<T>(key, () => queryFnRef.current(), {
        staleTimeMs,
        gcTimeMs,
        forceRefresh: true,
      });
    } catch {
      return cache.getSnapshot<T>(key)?.data;
    }
  }, [cache, enabled, gcTimeMs, key, staleTimeMs]);

  const mutate = useCallback(
    (next: T) => {
      cache.setData<T>(key, next, { staleTimeMs, gcTimeMs });
    },
    [cache, gcTimeMs, key, staleTimeMs]
  );

  return {
    data: snap?.data,
    error: snap?.error ?? null,
    isLoading: Boolean(enabled && !snap?.data && snap?.isFetching),
    isValidating: Boolean(snap?.isFetching),
    isStale,
    refetch,
    mutate,
  };
}
