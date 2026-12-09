import {
  searchServerTransactions,
  type ServerTransactionQueryParams,
  type SyncClientConfig,
  type TransactionSearchResult,
} from '../../storage/syncClient';
import { useQuery } from '../query/useQuery';

export function buildTransactionsCacheKey(
  householdId: string,
  params: ServerTransactionQueryParams
): string {
  const ordered = Object.keys(params)
    .sort()
    .map((k) => {
      const val = params[k as keyof ServerTransactionQueryParams];
      return val !== undefined && val !== null && val !== '' ? `${k}=${String(val)}` : '';
    })
    .filter(Boolean)
    .join('&');
  return `transactions:${householdId || 'default'}:${ordered}`;
}

export function useServerTransactionsQuery({
  config,
  householdId = 'default',
  params,
  enabled = false,
}: {
  config: SyncClientConfig;
  householdId?: string;
  params: ServerTransactionQueryParams;
  enabled?: boolean;
}) {
  const cacheKey = buildTransactionsCacheKey(householdId, params);
  return useQuery<TransactionSearchResult | null>({
    key: cacheKey,
    queryFn: () => searchServerTransactions(config, params),
    staleTimeMs: 15_000,
    enabled,
  });
}
