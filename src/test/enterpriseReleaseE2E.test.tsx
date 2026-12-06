import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession } from '../utils/auth';
import {
  allocateMinorUnitsEvenly,
  computeAccountBalance,
  computeCategorySpending,
  computeMonthlySummary,
  fromMinorUnits,
  toMinorUnits,
} from '../utils/calculations';
import { computeDerivedSavingsPct } from '../utils/billingCatalog';
import { buildTransactionFingerprint, validateCsvPreviewRows } from '../utils/csv';
import type { Account, Category, Transaction } from '../types/finance';

describe('Enterprise Release E2E — UI, Math Precision, Refunds, Derived Savings & SEO (E01–E03, E07, E08, E10)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    document.documentElement.lang = 'en';
    window.history.replaceState({}, '', '/');
  });

  it('E01 & E08: persists Gujarati across reload, keeps ₹450 Amul parity across Hero <-> Demo 1, and toggles index vs noindex SEO meta', () => {
    const first = render(<App />);

    // Public route should set index, follow & canonical
    const robotsPublic = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    expect(robotsPublic?.content).toBe('index, follow');

    // Toggle Gujarati -> switch to app -> verify noindex, nofollow -> reload & verify lang='gu'
    const switcher = screen.getByTestId('language-switcher');
    fireEvent.click(switcher.querySelectorAll('button')[1]);
    expect(localStorage.getItem('hearthledger_lang_v1')).toBe('gu');
    expect(document.documentElement.lang).toBe('gu');

    // Add ₹450 Amul bill from Demo 1 & verify synchronized Hero & Demo 1 count
    const heroBtn = screen.getByRole('button', { name: /₹450 અમૂલ દૂધનું બિલ ઉમેરો/i });
    fireEvent.click(heroBtn);
    expect(screen.getAllByText(/૪ નોંધો/).length).toBeGreaterThanOrEqual(1);

    // Unmount and remount cleanly (simulating reload with saved localStorage lang)
    first.unmount();
    render(<App />);
    expect(document.documentElement.lang).toBe('gu');
    const secondSwitcher = screen.getByTestId('language-switcher');
    expect(secondSwitcher.querySelectorAll('button')[1]).toHaveAttribute('aria-pressed', 'true');

    // Signed-in workspace enforces noindex, nofollow
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/overview');
    render(<App />);
    const robotsPrivate = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    expect(robotsPrivate?.content).toBe('noindex, nofollow');
  });

  it('E03: computes exact paise precision, remainder-safe splits, refund offsets, and Unicode Gujarati CSV deduplication', () => {
    // 1. Float drift immunity (0.1 + 0.2 -> 0.30 exact)
    expect(fromMinorUnits(toMinorUnits(0.1) + toMinorUnits(0.2))).toBe(0.3);

    // 2. Remainder-safe 3-way split on ₹100.00 -> ₹33.34 + ₹33.33 + ₹33.33 = ₹100.00
    expect(allocateMinorUnitsEvenly(10000, 3)).toEqual([3334, 3333, 3333]);

    // 3. Refund credits account balance, subtracts from expense, adds 0 to income
    const accounts: Account[] = [
      {
        id: 'acc-1',
        name: 'Bank',
        type: 'checking',
        ownerId: 'm-1',
        color: '#003527',
        currency: 'INR',
        initialBalance: 1000,
      },
    ];
    const cats: Category[] = [
      {
        id: 'cat-g',
        name: 'Groceries',
        type: 'expense',
        icon: '🛒',
        color: '#064E3B',
        budgetLimit: 1000,
      },
      { id: 'cat-s', name: 'Salary', type: 'income', icon: '💼', color: '#0F766E' },
    ];
    const txs: Transaction[] = [
      {
        id: 'tx-inc',
        type: 'income',
        amount: 500,
        baseAmount: 500,
        currency: 'INR',
        date: '2026-12-01',
        merchant: 'Employer',
        categoryId: 'cat-s',
        accountId: 'acc-1',
        memberId: 'm-1',
        tags: [],
        note: '',
        status: 'cleared',
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 'tx-exp',
        type: 'expense',
        amount: 200.1,
        baseAmount: 200.1,
        currency: 'INR',
        date: '2026-12-02',
        merchant: 'Store',
        categoryId: 'cat-g',
        accountId: 'acc-1',
        memberId: 'm-1',
        tags: [],
        note: '',
        status: 'cleared',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        id: 'tx-ref',
        type: 'refund',
        amount: 50.05,
        baseAmount: 50.05,
        currency: 'INR',
        date: '2026-12-03',
        merchant: 'Store Refund',
        categoryId: 'cat-g',
        accountId: 'acc-1',
        memberId: 'm-1',
        tags: [],
        note: '',
        status: 'cleared',
        createdAt: '2026-12-03T10:00:00Z',
        refundOfTxId: 'tx-exp',
      },
    ];

    expect(computeAccountBalance(accounts[0], txs)).toBe(1349.95);
    expect(computeMonthlySummary(txs, '2026-12')).toMatchObject({
      month: '2026-12',
      income: 500,
      expense: 150.05,
      netSavings: 349.95,
      savingsRate: 70,
    });
    expect(computeCategorySpending(txs, cats, '2026-12')[0].spent).toBe(150.05);

    // 4. Gujarati Unicode fingerprint normalization preserves Gujarati vowel matras while catching duplicates
    expect(buildTransactionFingerprint('2026-12-05', 450, 'અમૂલ પાર્લર')).toBe(
      '2026-12-05::450.00::અમૂલપાર્લર'.normalize('NFKC')
    );
    expect(buildTransactionFingerprint('2026-12-05', 450, 'અમૂલ પાર્લર')).not.toBe(
      buildTransactionFingerprint('2026-12-05', 450, 'રિલાયન્સ સ્ટોર')
    );

    // 5. Row-level CSV validation preview flags invalid date & bad amount
    const csvCheck = validateCsvPreviewRows(
      [
        ['not-a-date', 'Bad Row', '100'],
        ['2026-12-05', 'Amul Dairy', '450'],
      ],
      { dateCol: 0, merchantCol: 1, amountCol: 2, typeCol: -1, categoryCol: -1, noteCol: -1 }
    );
    expect(csvCheck.validCount).toBe(1);
    expect(csvCheck.errors).toHaveLength(1);
    expect(csvCheck.errors[0].rowNumber).toBe(1);
  });

  it('E07 & E10: computes honest derived annual savings and renders USD Save 50% badge without inflating flat INR pricing', () => {
    expect(computeDerivedSavingsPct(100, 100)).toBe(0);
    expect(computeDerivedSavingsPct(250, 1500)).toBe(50);
    expect(computeDerivedSavingsPct(800, 7900)).toBe(18);

    createGuestDemoSession(0);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Pricing & Plan/i }));

    // Flat INR intro shows zero inflated "Save %" pill
    fireEvent.click(screen.getByRole('button', { name: 'INR' }));
    expect(screen.queryByText(/Save \d+%/i)).not.toBeInTheDocument();

    // USD shows derived mathematical "Save 50%" and "Save 18%"
    fireEvent.click(screen.getByRole('button', { name: 'USD' }));
    expect(screen.getByText('Save 50%')).toBeInTheDocument();
    expect(screen.getByText('Save 18%')).toBeInTheDocument();

    // Verify accessible heading and free tier limit inside comparison section
    const matrixHeading = screen.getByRole('heading', { name: /Compare plans side by side/i });
    expect(within(matrixHeading.parentElement!.parentElement!).getAllByText(/Up to 4/i).length).toBeGreaterThanOrEqual(1);
  });
});
