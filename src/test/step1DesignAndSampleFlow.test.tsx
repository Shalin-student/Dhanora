import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { formatMoney } from '../utils/currency';
import { createIndianSampleState, INDIAN_SAMPLE_GROCERIES_CAT_ID } from '../data/indianSampleSeed';
import { computeCategoryEntries, todayISO } from '../utils/calculations';

describe('Step 1 Design System, Coherent INR Sample Flow & Gujarati End-to-End Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
  });

  it('formats Indian Rupees with Indian digit grouping, decimals when present, negatives, and privacy masking', () => {
    expect(formatMoney(1234567.89, 'INR')).toBe('₹12,34,567.89');
    expect(formatMoney(155000, 'INR')).toBe('₹1,55,000');
    expect(formatMoney(-14800, 'INR')).toBe('-₹14,800');
    expect(formatMoney(-1234.5, 'INR')).toBe('-₹1,234.50');
    expect(formatMoney(9250, 'INR', true)).toBe('₹••••');
  });

  it('keeps coherent INR numbers identical down to the rupee between Homepage and Sample Household Overview', async () => {
    const sampleState = createIndianSampleState('en');
    const month = todayISO().slice(0, 7);
    const groceryEntries = computeCategoryEntries(
      sampleState.transactions,
      month,
      INDIAN_SAMPLE_GROCERIES_CAT_ID,
      'expense'
    );
    expect(groceryEntries.reduce((s, e) => s + e.amount, 0)).toBe(9250);

    render(<App />);

    // Homepage statement values match Patel Household seed exactly
    expect(screen.getByText('₹1,55,000')).toBeInTheDocument();
    expect(screen.getAllByText('₹85,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('+₹70,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹9,250').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Mint Verified/i)).not.toBeInTheDocument();

    // Open Sample Month -> Dashboard agrees to the exact rupee and shows Sample household bar + Exit sample
    fireEvent.click(screen.getAllByRole('button', { name: /Explore a sample month/i })[0]);

    expect(await screen.findByText('Household Financial Pulse')).toBeInTheDocument();
    expect(screen.getAllByText('Sample household').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹1,55,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹85,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('+₹70,000').length).toBeGreaterThanOrEqual(1);

    // Selecting Groceries on desktop shows inline entry table matching ₹9,250
    const grocButtons = screen.getAllByRole('button', { name: /Groceries/i });
    fireEvent.click(grocButtons[0]);
    expect(screen.getAllByText('D-Mart Supermart').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹4,650').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹2,840').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹1,760').length).toBeGreaterThanOrEqual(1);
  });

  it('completes the phone Gujarati end-to-end journey including mobile detail sheet, exit to same month, and privacy masking', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    render(<App />);

    // 1. Phone homepage -> switch language to Gujarati (visible at 390px)
    const switcher = screen.getByTestId('language-switcher');
    fireEvent.click(within(switcher).getByRole('button', { name: 'ગુજ' }));
    expect(document.documentElement.lang).toBe('gu');
    expect(screen.getByText(/પટેલ પરિવાર/)).toBeInTheDocument();

    // 2. Enter Sample Month in Gujarati
    fireEvent.click(screen.getAllByRole('button', { name: /નમૂના મહિનો તપાસો/i })[0]);
    expect(await screen.findByText('પરિવારની આર્થિક સ્થિતિ')).toBeInTheDocument();
    expect(screen.getAllByText('નમૂના પરિવાર').length).toBeGreaterThanOrEqual(1);

    // 3. Open Grocery total on phone -> opens accessible dialog with itemized Gujarati entries
    const groceriesBtn = screen.getAllByRole('button', { name: /કરિયાણું અને રાશન/i })[0];
    groceriesBtn.focus();
    fireEvent.click(groceriesBtn);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/ડી-માર્ટ સુપરમાર્ટ/)).toBeInTheDocument();
    expect(within(dialog).getByText('₹4,650')).toBeInTheDocument();

    // Close with Escape and stay on sample dashboard in Gujarati
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // 4. Exit sample -> returns cleanly to public homepage in Gujarati
    fireEvent.click(screen.getByRole('button', { name: /નમૂનામાંથી બહાર નીકળો/i }));
    expect(await screen.findByText(/તમારા પરિવારનો માસિક હિસાબ/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('gu');

    // 5. Mask amounts -> BOTH summary AND opened category entry details honor ₹•••• masking
    fireEvent.click(screen.getByRole('button', { name: /કરિયાણું અને રાશન/i }));
    fireEvent.click(screen.getByRole('button', { name: /રકમ છુપાવો/i }));
    const maskedCells = screen.getAllByText('₹••••');
    expect(maskedCells.length).toBeGreaterThanOrEqual(5);
  });
});
