import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createSeedState } from '../data/seed';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { persistAuthSession } from '../utils/auth';

describe('Phase C UI: Read-Only Advisor Ribbon & 409 Sync Conflict Banner', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('renders the Read-only advisor ribbon, hides write buttons, and blocks shortcut N', async () => {
    persistAuthSession({
      token: 'demo-adv-token',
      userId: 'usr-adv-1',
      householdId: 'hh-patel-1',
      householdName: 'Patel Household',
      name: 'CA Mehta',
      email: 'ca@patel.in',
      role: 'advisor',
      memberId: 'm-adv-1',
      avatar: '💼',
      isDemo: true,
    });

    render(<App />);

    expect(
      await screen.findByText(/Read-only advisor view — you can review ledgers, budgets, and reports/i)
    ).toBeInTheDocument();

    // Navigate to Transactions: Export CSV is available, Add transaction & Import CSV input are hidden
    fireEvent.click(screen.getByRole('button', { name: /Transactions/i }));
    expect(await screen.findByRole('button', { name: /Export CSV/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add transaction/i })).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();

    // Pressing 'n' shortcut must not open QuickAddModal for read-only advisor
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the 409 Sync Conflict recovery banner with Backup, Load Latest, and Keep Local actions', async () => {
    const remoteState = createSeedState();
    remoteState.settings.householdName = 'Remote Updated Household';

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method || 'GET').toUpperCase();
        if (url.includes('/api/health')) {
          return new Response(JSON.stringify({ ok: true, revision: 0 }), { status: 200 });
        }
        if (url.includes('/api/state') && method === 'PUT') {
          return new Response(
            JSON.stringify({
              error: 'SYNC_CONFLICT',
              serverRevision: 7,
              serverState: remoteState,
              updatedAt: '2026-12-04T06:00:00Z',
              activity: [],
            }),
            { status: 409 }
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      })
    );

    persistAuthSession({
      token: 'demo-admin-token',
      userId: 'usr-admin-1',
      householdId: 'hh-sync-test',
      householdName: 'Local Household',
      name: 'Aarav',
      email: 'aarav@patel.in',
      role: 'admin',
      memberId: 'm-alex',
      avatar: '🧑🏽‍💻',
      isDemo: true,
    });

    render(<App />);

    // Click top header Sync button -> triggers syncNow() -> receives 409 SYNC_CONFLICT
    const syncBtn = await screen.findByRole('button', { name: /Multi-device sync status/i });
    await act(async () => {
      fireEvent.click(syncBtn);
    });

    expect(
      await screen.findByText(/Sync conflict — another device saved newer household updates/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download JSON backup first/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Load latest household state/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Keep my device changes/i })).toBeInTheDocument();

    // Choosing "Load latest household state" applies remote snapshot and clears conflict banner
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Load latest household state/i }));
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/Sync conflict — another device saved newer household updates/i)
      ).not.toBeInTheDocument();
    });
    expect((await screen.findAllByText('Remote Updated Household')).length).toBeGreaterThan(0);
  });
});
