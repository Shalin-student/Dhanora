import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession } from '../utils/auth';
import { buildWorkspaceUrl, parsePublicLocation, parseWorkspaceLocation } from '../utils/routes';

describe('Phase A: Shareable Workspace URLs, Browser Back/Refresh & Recovery States', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('parses and builds workspace and public URLs accurately', () => {
    expect(buildWorkspaceUrl('transactions', { month: '2026-11', categoryId: 'cat-groceries' })).toBe(
      '/app/transactions?month=2026-11&cat=cat-groceries'
    );
    expect(parseWorkspaceLocation('/app/budgets', '?month=2026-10&member=m-1')).toEqual({
      view: 'budgets',
      month: '2026-10',
      memberId: 'm-1',
      categoryId: undefined,
      isUnknownSubpath: false,
    });
    expect(parseWorkspaceLocation('/app/nonexistent')?.isUnknownSubpath).toBe(true);
    expect(parsePublicLocation('/unknown-page-xyz').route).toBe('not-found');
    expect(parsePublicLocation('/app/reports').route).toBe('auth-required');
  });

  it('shows a helpful 404 screen on unknown public routes with working recovery actions', async () => {
    window.history.replaceState({}, '', '/old-broken-page');
    render(<App />);

    expect(screen.getByText('This page is not in your household account book')).toBeInTheDocument();
    expect(screen.getByText('/old-broken-page')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Go to Homepage/i }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByText(/Your family’s monthly account book/i)).toBeInTheDocument();
  });

  it('prompts signed-out visitors opening a /app/* deep link to Sign in or Explore Sample Month', () => {
    window.history.replaceState({}, '', '/app/budgets');
    render(<App />);

    expect(screen.getByText('Sign in to open this household page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
    expect(window.location.pathname).toBe('/signin');
    expect(screen.getByText(/Sign in to your household/i)).toBeInTheDocument();
  });

  it('shows an expired invite recovery banner when /invite?code=... returns 404 and lets user start their own household', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'INVITE_INVALID_OR_EXPIRED' }), { status: 404 }))
    );
    window.history.replaceState({}, '', '/invite?code=EXPIRED999');

    render(<App />);
    expect(
      await screen.findByText('This family invite link has expired or was already used')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start my own household instead/i }));
    expect(window.location.pathname).toBe('/signup');
    expect(window.location.search).toBe('');
    expect(
      screen.queryByText('This family invite link has expired or was already used')
    ).not.toBeInTheDocument();
  });

  it('syncs signed-in views to shareable URLs, handles browser Back/Forward, and preserves deep links on reload', async () => {
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/transactions?month=2026-10');
    render(<App />);

    // Deep link opens Transactions Ledger directly with preserved month
    expect(await screen.findByText('Transactions Ledger')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/app/transactions');
    expect(window.location.search).toContain('month=2026-10');

    // Navigate to Budgets -> URL updates to /app/budgets
    fireEvent.click(screen.getByRole('button', { name: /Budgets & 50\/30\/20/i }));
    expect(await screen.findByText(/Monthly Budgets/i)).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/app/budgets'));

    // Simulate browser Back to /app/transactions?month=2026-10
    act(() => {
      window.history.replaceState({}, '', '/app/transactions?month=2026-10');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText('Transactions Ledger')).toBeInTheDocument();
  });

  it('renders a calm role-boundary recovery screen when a Dependent opens a restricted deep link', async () => {
    createGuestDemoSession(2); // Leo Carter (dependent)
    window.history.replaceState({}, '', '/app/safety');
    render(<App />);

    expect(screen.getByText('This section is outside your household role')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Return to Overview/i }));
    expect(await screen.findByText(/Allowance & Goals/i)).toBeInTheDocument();
  });

  it('catches unexpected render errors inside ErrorBoundary with reload and backup controls', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Crashy: React.FC = () => {
      throw new Error('Simulated chart crash');
    };
    render(
      <ErrorBoundary>
        <Crashy />
      </ErrorBoundary>
    );
    expect(screen.getByText('Something interrupted this screen')).toBeInTheDocument();
    expect(screen.getByText('Simulated chart crash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload screen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download JSON backup/i })).toBeInTheDocument();
    spy.mockRestore();
  });
});
