import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession } from '../utils/auth';

describe('Engineering Hardening: Duplicate Taps, Error Recovery & Mobile Ledger Cards', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
  });

  it('prevents duplicate transaction submission on repeated Save taps inside QuickAddModal and preserves fields on error', async () => {
    createGuestDemoSession(0);
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Transactions/i }));
    await screen.findByText('Transactions Ledger');

    fireEvent.click(screen.getByRole('button', { name: /Add transaction/i }));
    const amountInput = await screen.findByPlaceholderText('0.00');
    const merchantInput = screen.getByPlaceholderText(/Trader Joe/i);

    // Invalid amount keeps form open and preserves entered merchant
    fireEvent.change(merchantInput, { target: { value: 'Amul Parlour' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid amount greater than 0/i);
    expect((merchantInput as HTMLInputElement).value).toBe('Amul Parlour');

    // Valid amount + double submit click creates ONLY 1 row
    fireEvent.change(amountInput, { target: { value: '185' } });
    const form = merchantInput.closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    const rows = await screen.findAllByText('Amul Parlour');
    expect(rows.length).toBe(1);
  });

  it('shows clear CSV recovery error when uploading empty CSV without losing view state', async () => {
    createGuestDemoSession(0);
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Transactions/i }));
    await screen.findByText('Transactions Ledger');

    const fileInput = document.querySelector('input[type="file"][accept*=".csv"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const emptyCsv = new File(['Date,Merchant,Amount\n'], 'empty.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [emptyCsv] } });

    expect(
      await screen.findByText(/This CSV needs a header row plus at least one transaction row/i)
    ).toBeInTheDocument();
  });

  it('renders mobile transaction cards (zero table) when viewport <= 767px', async () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      createGuestDemoSession(0);
      const { container } = render(<App />);

      fireEvent.click(screen.getByRole('button', { name: /Bottom bar ledger/i }));
      await screen.findByText('Transactions Ledger');

      expect(container.querySelector('table')).toBeNull();
      expect(screen.getAllByRole('button', { name: /Edit /i }).length).toBeGreaterThanOrEqual(1);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it('preserves user email on failed Sign In and offers inline Forgot Password recovery', async () => {
    window.history.replaceState({}, '', '/signin');
    render(<App />);

    const emailInput = screen.getByLabelText('Email Address') as HTMLInputElement;
    const pwInput = screen.getByLabelText('Password / Passphrase') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'wronguser@dhanora.in' } });
    fireEvent.change(pwInput, { target: { value: 'wrongpass123' } });

    fireEvent.click(screen.getByRole('button', { name: 'Sign In to Workspace' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Incorrect email or password/i);
    expect(emailInput.value).toBe('wronguser@dhanora.in');

    // Inline recovery action inside alert switches directly to Forgot Password keeping email intact
    const forgotButtons = screen.getAllByRole('button', { name: 'Forgot password?' });
    fireEvent.click(forgotButtons[0]);
    expect(screen.getByText('Reset your household password')).toBeInTheDocument();
    expect((screen.getByLabelText('Email Address') as HTMLInputElement).value).toBe(
      'wronguser@dhanora.in'
    );
  });
});
