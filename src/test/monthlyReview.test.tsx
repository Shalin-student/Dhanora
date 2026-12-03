import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession } from '../utils/auth';

describe('Phase B: Monthly Review, Collapsible Navigation & Linked Budget/Report Totals', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('opens Monthly Review via sidebar (/app/review), drills into filtered Ledger by category, and returns cleanly', async () => {
    createGuestDemoSession(0);
    render(<App />);

    const reviewNavBtn = await screen.findByRole('button', { name: /Monthly Review/i });
    fireEvent.click(reviewNavBtn);

    expect(await screen.findByText(/Monthly household check-in/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/app/review');

    // Category spending table has clickable rows (e.g. Housing / Groceries)
    const groceriesRow = await screen.findByRole('button', { name: /Groceries/i });
    fireEvent.click(groceriesRow);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/transactions');
      expect(window.location.search).toContain('cat=');
    });

    const backBtn = await screen.findByRole('button', { name: /← Back to Monthly Review/i });
    fireEvent.click(backBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/review');
      expect(screen.getByText(/Monthly household check-in/i)).toBeInTheDocument();
    });
  });

  it('respects Privacy Masking and switches to Gujarati cleanly on Monthly Review', async () => {
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/review');
    render(<App />);

    expect(await screen.findByText(/Monthly household check-in/i)).toBeInTheDocument();

    // Toggle Privacy Masking from top header button
    const privacyBtn = screen.getByRole('button', { name: /Toggle privacy mode/i });
    fireEvent.click(privacyBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/••••/).length).toBeGreaterThan(0);
    });

    // Switch language to Gujarati
    const guBtn = screen.getByRole('button', { name: 'ગુજ' });
    fireEvent.click(guBtn);

    expect(await screen.findByText('માસિક હિસાબ તપાસ')).toBeInTheDocument();
  });

  it('allows collapsing and expanding the secondary Planning Tools sidebar group', async () => {
    createGuestDemoSession(0);
    render(<App />);

    const toolsToggle = await screen.findByRole('button', { name: /Planning Tools/i });
    expect(toolsToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Automation & Rules/i })).toBeInTheDocument();

    fireEvent.click(toolsToggle);
    expect(toolsToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /Automation & Rules/i })).not.toBeInTheDocument();

    fireEvent.click(toolsToggle);
    expect(toolsToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Automation & Rules/i })).toBeInTheDocument();
  });

  it('drills from Budgets and Reports category totals directly to filtered Ledger and returns', async () => {
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/budgets');
    render(<App />);

    const inspectGroceries = await screen.findByRole('button', {
      name: /Inspect Groceries & Pantry entries in Ledger/i,
    });
    fireEvent.click(inspectGroceries);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/transactions');
      expect(window.location.search).toContain('cat=');
    });

    fireEvent.click(await screen.findByRole('button', { name: /← Back to Budgets/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/budgets');
    });

    // Navigate to Reports and drill down from a category total
    fireEvent.click(screen.getByRole('button', { name: /Reports & Export/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/reports');
    });

    const reportCategoryBtn = await screen.findByRole('button', { name: /Groceries/i });
    fireEvent.click(reportCategoryBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/transactions');
    });

    fireEvent.click(await screen.findByRole('button', { name: /← Back to Reports/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/reports');
    });
  });
});
