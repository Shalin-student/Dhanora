import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createIndianSampleState } from '../data/indianSampleSeed';
import { resetMemoryFallbackForTests } from '../storage/repository';
import { createGuestDemoSession } from '../utils/auth';
import {
  detectBankCsvPreset,
  detectCsvDuplicates,
  mapCsvRowsToTransactions,
  parseCsvText,
  parseFlexibleCsvDate,
} from '../utils/csv';
import {
  computeFinancialYearSummary,
  exportFinancialYearCaCsv,
  getIndianFinancialYear,
} from '../utils/financialYear';
import { parseIndianFinanceSms } from '../utils/smsParser';

describe('V2: Indian Bank CSV Presets, Offline UPI/Bank SMS Parser & Financial Year CA Summary', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('parses Indian DD/MM/YYYY, DD-MMM-YY, and ISO dates accurately', () => {
    expect(parseFlexibleCsvDate('18/12/2026')).toBe('2026-12-18');
    expect(parseFlexibleCsvDate('04-12-26')).toBe('2026-12-04');
    expect(parseFlexibleCsvDate('04-Dec-2026')).toBe('2026-12-04');
    expect(parseFlexibleCsvDate('05 Mar 27')).toBe('2027-03-05');
    expect(parseFlexibleCsvDate('2026-12-01')).toBe('2026-12-01');
    expect(parseFlexibleCsvDate('12/25/2026')).toBe('2026-12-25');
    expect(parseFlexibleCsvDate('not-a-date')).toBeNull();
  });

  it('auto-detects HDFC, ICICI, SBI, and Axis CSV headers and maps separate Debit/Credit columns cleanly', () => {
    const sample = createIndianSampleState('en');
    const defaults = {
      accountId: sample.accounts[0].id,
      memberId: sample.members[0].id,
      baseCurrency: 'INR' as const,
      exchangeRates: sample.settings.exchangeRates,
      categories: sample.categories,
      rules: sample.rules,
    };

    // 1. HDFC Bank CSV
    const hdfcCsv = [
      'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      '18/12/2026,UPI-DMART READY-1234@okhdfcbank,0000123456,18/12/2026,"2,450.50",,"1,45,000.00"',
      '01/12/2026,NEFT CR-INFOSYS SALARY,0000999888,01/12/2026,,"1,25,000.00","1,47,450.50"',
    ].join('\n');
    const hdfcRows = parseCsvText(hdfcCsv);
    const hdfcDetected = detectBankCsvPreset(hdfcRows[0]);
    expect(hdfcDetected.preset.id).toBe('hdfc');
    expect(hdfcDetected.confidence).toBe('bank');
    const hdfcTxs = mapCsvRowsToTransactions(hdfcRows.slice(1), hdfcDetected.mapping, defaults);
    expect(hdfcTxs).toHaveLength(2);
    expect(hdfcTxs[0]).toMatchObject({
      date: '2026-12-18',
      type: 'expense',
      amount: 2450.5,
      merchant: 'UPI-DMART READY-1234@okhdfcbank',
    });
    expect(hdfcTxs[1]).toMatchObject({
      date: '2026-12-01',
      type: 'income',
      amount: 125000,
    });

    // Duplicate detection catches re-importing the same HDFC batch
    const dupCheck = detectCsvDuplicates(hdfcTxs, hdfcTxs);
    expect(dupCheck.unique).toHaveLength(0);
    expect(dupCheck.duplicates).toHaveLength(2);

    // 2. SBI Bank CSV (DD-MMM-YY dates)
    const sbiCsv = [
      'Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance',
      '04-Dec-26,04-Dec-26,UPI/DR/ZOMATO MEDIA,UTR991122,480.00,,52000.00',
      '05-Dec-26,05-Dec-26,INTEREST CREDIT,INT001,,325.75,52325.75',
    ].join('\n');
    const sbiRows = parseCsvText(sbiCsv);
    const sbiDetected = detectBankCsvPreset(sbiRows[0]);
    expect(sbiDetected.preset.id).toBe('sbi');
    const sbiTxs = mapCsvRowsToTransactions(sbiRows.slice(1), sbiDetected.mapping, defaults);
    expect(sbiTxs[0]).toMatchObject({ date: '2026-12-04', type: 'expense', amount: 480 });
    expect(sbiTxs[1]).toMatchObject({ date: '2026-12-05', type: 'income', amount: 325.75 });

    // 3. ICICI & Axis auto-detection
    expect(
      detectBankCsvPreset(['Transaction Date', 'Transaction Remarks', 'Withdrawal Amount (INR )', 'Deposit Amount (INR )']).preset.id
    ).toBe('icici');
    expect(
      detectBankCsvPreset(['Tran Date', 'CHQNO', 'PARTICULARS', 'DR', 'CR', 'BAL']).preset.id
    ).toBe('axis');
  });

  it('parses Indian Bank and UPI SMS alerts offline across HDFC, ICICI, SBI, Axis, GPay, and refunds', () => {
    const hdfcUpi = parseIndianFinanceSms(
      'Rs. 480.00 debited from A/c XX4821 on 04-12-26 to Zomato via UPI Ref No 634128901234.'
    );
    expect(hdfcUpi).toMatchObject({
      amount: 480,
      currency: 'INR',
      type: 'expense',
      merchant: 'Zomato',
      date: '2026-12-04',
      accountLast4: '4821',
      reference: '634128901234',
    });

    const iciciCard = parseIndianFinanceSms(
      'INR 3,450.75 spent on ICICI Bank Card XX9012 at DMart Ready on 18-Dec-26.'
    );
    expect(iciciCard).toMatchObject({
      amount: 3450.75,
      type: 'expense',
      merchant: 'DMart Ready',
      date: '2026-12-18',
      accountLast4: '9012',
    });

    const salaryCredit = parseIndianFinanceSms(
      'Your A/c XX7711 is credited with Rs. 1,15,000.00 on 01/12/2026 from Northstar Tech Payroll Ref UTR882211.'
    );
    expect(salaryCredit).toMatchObject({
      amount: 115000,
      type: 'income',
      merchant: 'Northstar Tech Payroll',
      date: '2026-12-01',
      accountLast4: '7711',
    });

    const vpaHandle = parseIndianFinanceSms(
      'Paid ₹249 to swiggy.instamart@okaxis via UPI on 05/12/2026.'
    );
    expect(vpaHandle).toMatchObject({
      amount: 249,
      type: 'expense',
      merchant: 'Swiggy Instamart',
      date: '2026-12-05',
    });

    expect(parseIndianFinanceSms('Hello family group chat!')).toBeNull();
  });

  it('prefills QuickAddModal directly from a pasted UPI SMS alert', async () => {
    createGuestDemoSession(0);
    render(<App />);

    // Open Quick Add via keyboard 'n'
    fireEvent.keyDown(window, { key: 'n' });
    const smsToggle = await screen.findByRole('button', { name: /Paste UPI \/ Bank SMS/i });
    fireEvent.click(smsToggle);

    const textarea = screen.getByPlaceholderText(/Rs\. 480\.00 debited/i);
    fireEvent.change(textarea, {
      target: {
        value: 'Rs. 625.50 debited from A/c XX4821 on 04-12-26 to Zomato via UPI Ref 99887766',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Fill from SMS/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('625.5')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Zomato')).toBeInTheDocument();
      expect(screen.getByDisplayValue('2026-12-04')).toBeInTheDocument();
    });
  });

  it('computes Indian Financial Year (Apr-Mar) boundaries, CA summary totals, CSV export, and renders inside ReportsView', async () => {
    expect(getIndianFinancialYear('2026-03')).toMatchObject({
      startYear: 2025,
      endYear: 2026,
      label: 'FY 2025-26',
      startDate: '2025-04-01',
      endDate: '2026-03-31',
    });
    expect(getIndianFinancialYear('2026-04')).toMatchObject({
      startYear: 2026,
      endYear: 2027,
      label: 'FY 2026-27',
      startDate: '2026-04-01',
      endDate: '2027-03-31',
    });

    const sample = createIndianSampleState('en');
    const fy = computeFinancialYearSummary(sample, 2026, 'all');
    expect(fy.totalIncome).toBeGreaterThan(0);
    expect(fy.totalExpense).toBeGreaterThan(0);
    expect(fy.netSavings).toBe(Number((fy.totalIncome - fy.totalExpense).toFixed(2)));
    expect(fy.taxBuckets.find((b) => b.id === 'hra')?.total).toBeGreaterThan(0);

    const csv = exportFinancialYearCaCsv(fy, 'Patel Household', 'INR', 'en');
    expect(csv).toContain('FY 2026-27');
    expect(csv).toContain('HRA / Sec 24(b)');
    expect(csv).toContain('Sec 80D Reference');

    // Render ReportsView and verify Financial Year CA Summary card appears
    createGuestDemoSession(0);
    window.history.replaceState({}, '', '/app/reports');
    render(<App />);

    expect(
      await screen.findByText(/Indian Financial Year \(Apr–Mar\) CA \/ ITR Summary/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export FY CA CSV/i })).toBeInTheDocument();
  });
});
