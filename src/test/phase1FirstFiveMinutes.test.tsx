import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { CalculatorsFireView } from '../pages/CalculatorsFireView';
import { FinanceProvider } from '../store/FinanceContext';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { compareRentVsBuy } from '../utils/planners';

describe('Phase 1: Repair the First Five Minutes (6 Dec 2026 Regressions)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
  });

  it('syncs the ₹450 Amul bill across Hero & Demo idempotently, drills to Sample Groceries, resets, and keeps real signups empty', async () => {
    const { unmount } = render(<App />);

    // Baseline: Hero & Demo both show 3 entries / ₹9,250 / ₹85,000 / +₹70,000
    expect(screen.getAllByText('₹9,250').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('₹85,000').length).toBeGreaterThanOrEqual(2);

    // Click Add ₹450 Amul Milk Bill twice -> idempotent! Only +₹450 once.
    const addAmulBtn = screen.getByRole('button', { name: /Add ₹450 Amul Milk Bill/i });
    fireEvent.click(addAmulBtn);
    fireEvent.click(addAmulBtn);

    expect(screen.getAllByText('₹9,700').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('₹85,450').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('+₹69,550').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('4 entries')).toBeInTheDocument();

    // Open Sample Household from Demo 1 link -> opens directly to Groceries entries including Amul ₹450
    fireEvent.click(screen.getByRole('button', { name: /Inspect this total in Sample Household/i }));
    expect(await screen.findByText('Household Financial Pulse')).toBeInTheDocument();
    expect((await screen.findAllByText('Amul Parlour · Milk & Curd')).length).toBeGreaterThanOrEqual(1);

    // Reset sample inside Dashboard restores 3 entries / ₹9,250
    fireEvent.click(screen.getByRole('button', { name: /Reset sample/i }));
    expect(screen.queryByText('Amul Parlour · Milk & Curd')).not.toBeInTheDocument();
    expect(screen.getAllByText('₹9,250').length).toBeGreaterThanOrEqual(1);

    // Creating a real household starts with an empty ledger
    fireEvent.click(screen.getByRole('button', { name: /Create your household/i }));
    expect(await screen.findByPlaceholderText(/Aarav Patel/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Aarav Patel/i), { target: { value: 'Neha Mehta' } });
    fireEvent.change(screen.getByPlaceholderText(/example\.com/i), {
      target: { value: 'neha.clean@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/6 characters/i), { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account & Enter Plan/i }));
    expect(await screen.findByText(/Your household account book is ready/i)).toBeInTheDocument();
    unmount();
  });

  it('persists explicit Gujarati selection across fresh App mounts', async () => {
    const first = render(<App />);
    const switcher = screen.getByTestId('language-switcher');
    fireEvent.click(switcher.querySelectorAll('button')[1]);
    expect(document.documentElement.lang).toBe('gu');
    expect(localStorage.getItem('hearthledger_lang_v1')).toBe('gu');
    first.unmount();

    // Simulate reload by re-mounting fresh App
    document.documentElement.lang = 'en';
    render(<App />);
    expect(document.documentElement.lang).toBe('gu');
    expect(screen.getAllByText(/નમૂના મહિનો તપાસો/).length).toBeGreaterThanOrEqual(1);
  });

  it('supports 0% interest-free loans cleanly in compareRentVsBuy and preserves typed 0/blank inputs in UI', () => {
    const zeroRate = compareRentVsBuy({
      homePrice: 15000,
      downPaymentPct: 20,
      loanRatePct: 0,
      loanYears: 1,
      monthlyRent: 500,
      rentGrowthPct: 0,
      homeAppreciationPct: 0,
      investmentReturnPct: 0,
      horizonYears: 1,
    });
    expect(zeroRate.loanTermMonths).toBe(12);
    expect(zeroRate.monthlyEmi).toBe(1000); // ₹12,000 / 12 = ₹1,000 exact

    render(
      <FinanceProvider>
        <CalculatorsFireView initialTab="rent-buy" embedded />
      </FinanceProvider>
    );
    const rateInput = screen.getByLabelText(/Home Loan Rate/i) as HTMLInputElement;
    fireEvent.change(rateInput, { target: { value: '0' } });
    expect(rateInput.value).toBe('0');
    expect(screen.getByText(/0% interest-free loan/i)).toBeInTheDocument();

    fireEvent.change(rateInput, { target: { value: '' } });
    expect(rateInput.value).toBe('');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
