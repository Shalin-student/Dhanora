import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryCache } from '../features/query/queryCache';
import { useQuery } from '../features/query/useQuery';
import { VirtualList } from '../design-system/VirtualList';
import { DesignSystemWorkbench } from '../design-system/DesignSystemWorkbench';

describe('Phase 2 — SWR Query Cache, Modular Architecture, Design System & 10k VirtualList', () => {
  it('deduplicates concurrent in-flight queries, supports prefix invalidation, Rollbacks optimistic mutations on error, and bounds LRU size', async () => {
    const cache = new QueryCache(4);
    let networkCalls = 0;
    const fetcher = async () => {
      networkCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { count: 42 };
    };

    const [r1, _r2, _r3, _r4, r5] = await Promise.all([
      cache.fetchQuery('transactions:hh1:page=1', fetcher),
      cache.fetchQuery('transactions:hh1:page=1', fetcher),
      cache.fetchQuery('transactions:hh1:page=1', fetcher),
      cache.fetchQuery('transactions:hh1:page=1', fetcher),
      cache.fetchQuery('transactions:hh1:page=1', fetcher),
    ]);
    expect(networkCalls).toBe(1);
    expect(r1).toEqual({ count: 42 });
    expect(r5).toEqual({ count: 42 });

    // Cached fresh hit does not re-fetch
    await cache.fetchQuery('transactions:hh1:page=1', fetcher);
    expect(networkCalls).toBe(1);

    // Prefix invalidation marks matching keys stale so next read revalidates
    expect(cache.invalidate('transactions:hh1:')).toBe(1);
    await cache.fetchQuery('transactions:hh1:page=1', fetcher);
    expect(networkCalls).toBe(2);

    // Optimistic mutation rolls back cleanly when server mutation fails
    await expect(
      cache.mutateOptimistic({
        key: 'transactions:hh1:page=1',
        optimisticData: { count: 999 },
        mutationFn: async () => {
          expect(cache.getSnapshot<{ count: number }>('transactions:hh1:page=1')?.data?.count).toBe(
            999
          );
          throw new Error('NETWORK_REJECTED');
        },
      })
    ).rejects.toThrow('NETWORK_REJECTED');
    expect(cache.getSnapshot<{ count: number }>('transactions:hh1:page=1')?.data?.count).toBe(42);

    // Bounded LRU eviction keeps size <= maxEntries (4)
    for (let i = 0; i < 10; i += 1) {
      cache.setData(`k-${i}`, i);
    }
    expect(cache.size()).toBeLessThanOrEqual(4);
  });

  it('mounts useQuery hook and updates reactively when cache mutates', async () => {
    const cache = new QueryCache(10);
    const fetcher = vi.fn<() => Promise<string>>().mockResolvedValue('Initial Ledger Summary');

    function Probe() {
      const { data, isLoading, mutate } = useQuery<string>({
        key: 'probe:summary',
        queryFn: fetcher,
        cache,
      });
      return (
        <div>
          <span>{isLoading ? 'Loading...' : data}</span>
          <button type="button" onClick={() => mutate('Optimistic Updated Summary')}>
            Mutate
          </button>
        </div>
      );
    }

    render(<Probe />);
    await waitFor(() => {
      expect(screen.getByText('Initial Ledger Summary')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mutate' }));
    expect(screen.getByText('Optimistic Updated Summary')).toBeInTheDocument();
  });

  it('renders 10,000 items in VirtualList with < 30 mounted DOM rows and scrolls to deep offsets seamlessly', () => {
    const tenThousand = Array.from({ length: 10_000 }, (_, i) => ({
      id: `tx-v-${i}`,
      label: `Entry #${i + 1} — ₹${100 + i}`,
    }));

    render(
      <VirtualList
        items={tenThousand}
        itemHeight={50}
        viewportHeight={400}
        overscan={4}
        getKey={(item) => item.id}
        ariaLabel="Ten thousand transactions"
        renderItem={(item) => <div>{item.label}</div>}
      />
    );

    const list = screen.getByRole('list', { name: 'Ten thousand transactions' });
    const initialMounted = screen.getAllByRole('listitem');
    expect(initialMounted.length).toBeLessThan(30);
    expect(screen.getByText('Entry #1 — ₹100')).toBeInTheDocument();
    expect(screen.queryByText('Entry #5001 — ₹5100')).not.toBeInTheDocument();

    // Scroll halfway down (index 5000 * 50px = 250,000px)
    Object.defineProperty(list, 'scrollTop', { value: 250_000, writable: true });
    fireEvent.scroll(list);

    expect(screen.getByText('Entry #5001 — ₹5100')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBeLessThan(30);
  });

  it('renders interactive DesignSystemWorkbench stories, accessible modal, and 25,000-row stress harness', () => {
    render(<DesignSystemWorkbench />);
    expect(
      screen.getByText('Component Storybook & Virtualization Workbench')
    ).toBeInTheDocument();

    // Navigate to Inputs & Modals story and open modal
    fireEvent.click(screen.getByRole('button', { name: 'Inputs & Modals' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Accessible Modal Dialog' }));
    expect(screen.getByRole('dialog', { name: 'Accessible Ledger Modal' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Navigate to 10,000-Row VirtualList story and switch to 25,000 rows
    fireEvent.click(screen.getByRole('button', { name: '10,000-Row VirtualList' }));
    fireEvent.click(screen.getByRole('button', { name: '25,000 rows' }));
    expect(screen.getByText(/25,000 Entries/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBeLessThan(30);
  });
});
