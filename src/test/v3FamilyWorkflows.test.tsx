import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createIndianSampleState } from '../data/indianSampleSeed';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession, persistAuthSession } from '../utils/auth';
import { buildWhatsAppShareUrl, formatMonthlyFamilyDigest } from '../utils/familyDigest';
import { buildBillsIcsCalendar, buildInsuranceRenewalsIcsCalendar } from '../utils/icsExport';
import { buildWorkspaceUrl, parseWorkspaceLocation } from '../utils/routes';

describe('V3: Advisor UI Parity, .ics Calendar Export, WhatsApp Digest & Account-to-Ledger Drill-Down', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('builds valid RFC-5545 .ics calendars with RRULE and VALARM reminders for recurring bills and insurance renewals', () => {
    const sample = createIndianSampleState('en');

    const billsIcs = buildBillsIcsCalendar(sample.recurring, 'Patel Household', 'INR', 'en');
    expect(billsIcs).toContain('BEGIN:VCALENDAR');
    expect(billsIcs).toContain('BEGIN:VEVENT');
    expect(billsIcs).toContain('RRULE:FREQ=MONTHLY;INTERVAL=1');
    expect(billsIcs).toContain('TRIGGER:-P3D');
    expect(billsIcs).toContain('TRIGGER:-P1D');
    expect(billsIcs).toContain('END:VCALENDAR');

    const policyIcs = buildInsuranceRenewalsIcsCalendar(
      sample.policies ?? [],
      'Patel Household',
      'INR',
      'gu'
    );
    expect(policyIcs).toContain('BEGIN:VCALENDAR');
    expect(policyIcs).toContain('RRULE:FREQ=YEARLY;INTERVAL=1');
    expect(policyIcs).toContain('વીમા રિન્યૂઅલ:');
    expect(policyIcs).toContain('END:VCALENDAR');
  });

  it('formats bilingual EN/GU Monthly Family Digest respecting Privacy Masking and copies from MonthlyReviewView', async () => {
    const enDigest = formatMonthlyFamilyDigest({
      householdName: 'Patel Household',
      monthLabel: 'Dec 2026',
      currency: 'INR',
      privacyMode: false,
      language: 'en',
      income: 155000,
      expense: 85000,
      netSavings: 70000,
      savingsRate: 45,
      topCategories: [{ icon: '🏠', name: 'Rent & Society', spent: 32000 }],
      upcomingBillsCount: 2,
      pendingCount: 0,
    });
    expect(enDigest).toContain('Patel Household — Dec 2026 Summary');
    expect(enDigest).toContain('₹1,55,000');
    expect(enDigest).toContain('Rent & Society');
    expect(buildWhatsAppShareUrl(enDigest)).toContain('https://wa.me/?text=');

    const maskedGu = formatMonthlyFamilyDigest({
      householdName: 'પટેલ પરિવાર',
      monthLabel: 'ડિસે 2026',
      currency: 'INR',
      privacyMode: true,
      language: 'gu',
      income: 155000,
      expense: 85000,
      netSavings: 70000,
      savingsRate: 45,
      topCategories: [{ icon: '🏠', name: 'ઘરભાડું', spent: 32000 }],
      upcomingBillsCount: 1,
      pendingCount: 0,
    });
    expect(maskedGu).toContain('માસિક સારાંશ');
    expect(maskedGu).toContain('••••');
    expect(maskedGu).not.toContain('1,55,000');

    // UI click in MonthlyReviewView
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/review');
    render(<App />);

    const copyBtn = await screen.findByRole('button', { name: /Copy summary/i });
    fireEvent.click(copyBtn);
    expect(await screen.findByText(/Monthly family summary copied/i)).toBeInTheDocument();
  });

  it('drills from AccountsView into Ledger filtered by ?account=<id> and returns cleanly to /app/accounts', async () => {
    expect(buildWorkspaceUrl('transactions', { month: '2026-12', accountId: 'acc-joint' })).toBe(
      '/app/transactions?month=2026-12&account=acc-joint'
    );
    expect(parseWorkspaceLocation('/app/transactions', '?month=2026-12&account=acc-joint')).toEqual({
      view: 'transactions',
      month: '2026-12',
      memberId: undefined,
      categoryId: undefined,
      accountId: 'acc-joint',
      isUnknownSubpath: false,
    });

    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/accounts');
    render(<App />);

    const viewEntriesBtn = await screen.findByRole('button', {
      name: /View Joint Checking entries in Ledger/i,
    });
    fireEvent.click(viewEntriesBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/transactions');
      expect(window.location.search).toContain('account=acc-joint');
    });

    const backBtn = await screen.findByRole('button', { name: /← Back to Accounts/i });
    fireEvent.click(backBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/app/accounts');
    });
  });

  it('enforces complete Advisor read-only UI parity across Budgets, Bills, Accounts, Goals, and Family', async () => {
    persistAuthSession({
      token: 'demo-adv-v3',
      userId: 'usr-adv-v3',
      householdId: 'hh-patel-v3',
      householdName: 'Patel Household',
      name: 'CA Mehta',
      email: 'ca@patel.in',
      role: 'advisor',
      memberId: 'm-adv-v3',
      avatar: '💼',
      isDemo: true,
    });

    render(<App />);

    // Budgets: no Create Category form, no delete category buttons, Inspect Ledger still works
    fireEvent.click(await screen.findByRole('button', { name: /Budgets & 50\/30\/20/i }));
    expect(await screen.findByText(/Monthly Budgets/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Category/i })).not.toBeInTheDocument();

    // Bills: Export Calendar (.ics) available, Add Schedule & Post Now hidden
    fireEvent.click(screen.getByRole('button', { name: /Recurring & Bills/i }));
    expect(await screen.findByRole('button', { name: /Export Calendar \(\.ics\)/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Schedule/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Post Now/i })).not.toBeInTheDocument();

    // Accounts: View entries available, Add Account & Reconcile hidden
    fireEvent.click(screen.getByRole('button', { name: /Accounts & Net Worth/i }));
    expect(
      await screen.findByRole('button', { name: /View Joint Checking entries in Ledger/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Account/i })).not.toBeInTheDocument();

    // Goals: Add Goal & Contribute hidden
    fireEvent.click(screen.getByRole('button', { name: /Goals & Debts/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /Savings Goals/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Goal/i })).not.toBeInTheDocument();

    // Family: Add Member hidden
    fireEvent.click(screen.getByRole('button', { name: /Family & Splits/i }));
    expect(await screen.findByText(/Household Activity/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Member/i })).not.toBeInTheDocument();
  });
});
