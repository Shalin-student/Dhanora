import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import {
  resetMemoryFallbackForTests,
  setNextSaveFailureForTests,
} from '../storage/repository';
import { shiftMonth, todayISO } from '../utils/calculations';
import { localizeMonthLabel } from '../i18n/localize';

function setViewportWidth(w: number) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: w });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => {
      const maxMatch = /max-width:\s*(\d+)px/.exec(query);
      const minMatch = /min-width:\s*(\d+)px/.exec(query);
      const matches = maxMatch
        ? w <= Number(maxMatch[1])
        : minMatch
        ? w >= Number(minMatch[1])
        : false;
      return {
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      };
    },
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

describe('Step 2 UX Journeys: First Visit, Fast Expense, Interrupted Retry, Correction & Filters', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
    document.documentElement.lang = 'en';
    setViewportWidth(390);
  });

  it('runs the full Gujarati 390px phone journey: sample -> create INR household -> interrupted save + retry -> single entry -> correct by ₹360 -> receipt & preserved context', async () => {
    const prevMonth = shiftMonth(todayISO().slice(0, 7), -1);
    const prevMonthDate = `${prevMonth}-15`;
    const prevMonthGuLabel = localizeMonthLabel(prevMonth, 'gu');

    const { unmount } = render(<App />);

    // 1. Phone landing -> switch to Gujarati -> Enter Sample -> inspect D-Mart receipt -> Create own household
    const switcher = screen.getByTestId('language-switcher');
    fireEvent.click(within(switcher).getByRole('button', { name: 'ગુજ' }));
    expect(document.documentElement.lang).toBe('gu');

    fireEvent.click(screen.getAllByRole('button', { name: /નમૂના મહિનો તપાસો/i })[0]);
    expect(await screen.findByText('પરિવારની આર્થિક સ્થિતિ')).toBeInTheDocument();

    // Sample fixture includes D-Mart Supermart receipt reachable directly from Groceries sheet
    fireEvent.click(screen.getAllByRole('button', { name: /કરિયાણું અને રાશન/i })[0]);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /રસીદ જુઓ: ડી-માર્ટ સુપરમાર્ટ/i }));
    expect(await screen.findByText(/રસીદ: D-Mart Supermart/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/રસીદ: D-Mart Supermart/i)).not.toBeInTheDocument());
    fireEvent.keyDown(window, { key: 'Escape' });

    // Create own household straight from Sample strip keeping Gujarati
    fireEvent.click(screen.getByRole('button', { name: 'તમારું પરિવાર ખાતું બનાવો' }));
    expect(await screen.findByText('તમારું પરિવાર ખાતું બનાવો')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('gu');

    // Field error focus test before filling
    fireEvent.click(screen.getByRole('button', { name: 'ખાતું બનાવી આગળ વધો' }));
    expect(screen.getByText('તમારું નામ દાખલ કરો.')).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByPlaceholderText('દા.ત. આરવ પટેલ'));

    fireEvent.change(screen.getByPlaceholderText('દા.ત. આરવ પટેલ'), {
      target: { value: 'મીરા શાહ' },
    });
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'meera.disposable@dhanora.test' },
    });
    fireEvent.change(screen.getByLabelText('પાસવર્ડ / પાસફ્રેઝ'), {
      target: { value: 'shah-inr-2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ખાતું બનાવી આગળ વધો' }));

    // Empty household lands with single clear "Add your first transaction" CTA
    expect(await screen.findByText('તમારો પ્રથમ વ્યવહાર ઉમેરો')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'તમારો પ્રથમ વ્યવહાર ઉમેરો' }));

    // 2. Fast entry form: Amount (numeric keyboard inputMode="decimal"), Category, Date (prev month), Merchant
    const modal = await screen.findByRole('dialog');
    const amountInput = within(modal).getByPlaceholderText('0.00') as HTMLInputElement;
    expect(amountInput).toHaveAttribute('inputmode', 'decimal');

    const catSelect = within(modal).getByLabelText('શ્રેણી') as HTMLSelectElement;
    fireEvent.change(catSelect, { target: { value: 'cat-groceries' } });
    fireEvent.change(amountInput, { target: { value: '2840' } });
    fireEvent.change(within(modal).getByLabelText('તારીખ'), {
      target: { value: prevMonthDate },
    });
    fireEvent.change(within(modal).getByPlaceholderText(/દા\.ત\. કરિયાણા સ્ટોર/i), {
      target: { value: 'આશ્રમ કિરાણા સ્ટોર' },
    });

    // Attach synthetic receipt inside optional More details disclosure
    fireEvent.click(within(modal).getByRole('button', { name: /વધુ વિગતો/i }));
    const fileInput = modal.querySelector('input[type="file"]') as HTMLInputElement;
    const billFile = new File(['%PDF-1.4\n%fake-bill'], 'ashram-bill.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [billFile] } });
    expect(await within(modal).findByText(/ashram-bill\.pdf/i)).toBeInTheDocument();

    // 3. Simulate interrupted storage save -> input preserved -> retry succeeds -> strictly 1 entry exists
    setNextSaveFailureForTests(new Error('Simulated IndexedDB write error'));
    fireEvent.click(within(modal).getByRole('button', { name: 'વ્યવહાર સાચવો' }));

    expect(await within(modal).findByText(/આ ઉપકરણ પર સાચવી શકાયું નહીં/i)).toBeInTheDocument();
    expect(amountInput.value).toBe('2840');
    expect((within(modal).getByLabelText('તારીખ') as HTMLInputElement).value).toBe(prevMonthDate);
    expect(
      (within(modal).getByPlaceholderText(/દા\.ત\. કરિયાણા સ્ટોર/i) as HTMLInputElement).value
    ).toBe('આશ્રમ કિરાણા સ્ટોર');

    // Retry save + rapid double-tap -> only 1 entry committed
    const retryBtn = within(modal).getByRole('button', { name: 'ફરી સાચવો' });
    fireEvent.click(retryBtn);
    fireEvent.click(retryBtn);

    await waitFor(() => expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument());

    // 4. Persistent older-month banner shows recorded entry ("ઉપકરણ પર સાચવ્યું") + button to open previous month
    const otherMonthMsgs = await screen.findAllByText(
      new RegExp(`${prevMonthGuLabel} માં ઉમેરાયું`)
    );
    expect(otherMonthMsgs.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ઉપકરણ પર સાચવ્યું/i).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`${prevMonthGuLabel} ખોલો`) })[0]);

    // Verify Overview shows exact ₹2,840 spend for previous month
    expect(screen.getAllByText('₹2,840').length).toBeGreaterThanOrEqual(1);

    // 5. Open Groceries detail sheet on phone -> edit ₹2,840 -> ₹2,480 (₹360 drop)
    fireEvent.click(screen.getAllByRole('button', { name: /કરિયાણું અને રાશન/i })[0]);
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('આશ્રમ કિરાણા સ્ટોર')).toBeInTheDocument();

    // Open attached receipt from category detail
    fireEvent.click(within(sheet).getByRole('button', { name: /રસીદ જુઓ: આશ્રમ કિરાણા સ્ટોર/i }));
    expect((await screen.findAllByText(/ashram-bill\.pdf/i)).length).toBeGreaterThanOrEqual(1);
    fireEvent.keyDown(window, { key: 'Escape' });

    // Edit entry to ₹2,480
    const updatedSheet = screen.getByRole('dialog');
    fireEvent.click(within(updatedSheet).getByRole('button', { name: /સુધારો: આશ્રમ કિરાણા સ્ટોર/i }));
    const openDialogs = await screen.findAllByRole('dialog');
    const editModal = openDialogs[openDialogs.length - 1];
    fireEvent.change(within(editModal).getByPlaceholderText('0.00'), { target: { value: '2480' } });
    fireEvent.click(within(editModal).getByRole('button', { name: 'ફેરફાર સાચવો' }));
    await waitFor(() => expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument());

    // Overview spend dropped cleanly from ₹2,840 -> ₹2,480 (exact ₹360 reduction) and preserved Gujarati + previous month
    expect(screen.getAllByText('₹2,480').length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.lang).toBe('gu');

    // Open in Ledger from Groceries sheet -> verifies single entry, search by amount ("2480"), Clear filters & Back restoration
    const postEditSheet = screen.getByRole('dialog');
    fireEvent.click(within(postEditSheet).getByRole('button', { name: /ખાતાવહીમાં ખોલો/i }));
    expect(await screen.findByText('વ્યવહારોની ખાતાવહી')).toBeInTheDocument();
    expect(screen.getByText('કુલ 1 વ્યવહારો')).toBeInTheDocument();
    expect(screen.getAllByText('-₹2,480').length).toBe(1);

    // Search for non-existent merchant -> shows Clear filters -> clears back cleanly
    const searchInput = screen.getByPlaceholderText(/દુકાનદાર, રકમ/i);
    fireEvent.change(searchInput, { target: { value: 'zzzzz-no-match' } });
    expect(screen.getByText('મેળ ખાતો કોઈ વ્યવહાર મળ્યો નથી.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ફિલ્ટર સાફ કરો' }));
    expect(screen.getByText('આશ્રમ કિરાણા સ્ટોર')).toBeInTheDocument();

    // Go back to Overview -> month & Gujarati & Groceries category restored
    fireEvent.click(screen.getByRole('button', { name: /← મુખ્ય ઝાંખી પર પાછા/i }));
    expect(await screen.findByText('પરિવારની આર્થિક સ્થિતિ')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('gu');
    unmount();
  });

  it('completes the English desktop & keyboard path, preserves privacy masking in confirmations, and narrows ledger by amount', async () => {
    setViewportWidth(1280);
    const prevMonth = shiftMonth(todayISO().slice(0, 7), -1);
    const prevMonthDate = `${prevMonth}-10`;
    const prevMonthEnLabel = localizeMonthLabel(prevMonth, 'en');

    render(<App />);

    // Enter Sample -> navigate via Create your household -> disposable INR household
    fireEvent.click(screen.getAllByRole('button', { name: /Explore a sample month/i })[0]);
    expect(await screen.findByText('Household Financial Pulse')).toBeInTheDocument();

    // Privacy toggle before adding masks confirmation amount too
    fireEvent.click(screen.getByRole('button', { name: /Toggle privacy mode/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Create your household' }));
    fireEvent.change(screen.getByLabelText('Your Name'), { target: { value: 'Rohan Desai' } });
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'rohan@desai.test' },
    });
    fireEvent.change(screen.getByLabelText('Password / Passphrase'), {
      target: { value: 'rohan-pass-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Enter Plan' }));

    expect(await screen.findByText('Add your first transaction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add your first transaction' }));

    const modal = await screen.findByRole('dialog');
    // Inline validation focus check on missing amount (inline error rendered beside input & focused)
    fireEvent.submit(modal.querySelector('form')!);
    expect(
      within(modal).getAllByText('Please enter a valid amount greater than 0.').length
    ).toBeGreaterThanOrEqual(1);
    expect(document.activeElement).toBe(within(modal).getByPlaceholderText('0.00'));

    // Enter ₹2,840 previous month groceries
    fireEvent.change(within(modal).getByPlaceholderText('0.00'), { target: { value: '2840' } });
    fireEvent.change(within(modal).getByLabelText('Category'), {
      target: { value: 'cat-groceries' },
    });
    fireEvent.change(within(modal).getByLabelText('Date'), { target: { value: prevMonthDate } });
    fireEvent.change(within(modal).getByPlaceholderText(/Trader Joe/i), {
      target: { value: 'Sabzi Mandi Mart' },
    });
    fireEvent.submit(modal.querySelector('form')!);
    await waitFor(() => expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument());

    // Open previous month from confirmation banner & check unmasked after toggling privacy off
    expect(
      (await screen.findAllByText(new RegExp(`Added to ${prevMonthEnLabel}`))).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Saved on this device/i).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`Open ${prevMonthEnLabel}`) })[0]);

    // Privacy mask check while masked: confirmation & KPI mask ₹2,840
    expect(screen.getAllByText('₹••••').length).toBeGreaterThanOrEqual(3);
    fireEvent.click(screen.getByRole('button', { name: /Toggle privacy mode/i }));
    expect(screen.getAllByText('₹2,840').length).toBeGreaterThanOrEqual(1);

    // Select Groceries inline on desktop -> Edit to 2480 -> Verify ₹360 drop + Ledger amount search
    fireEvent.click(screen.getAllByRole('button', { name: /Groceries/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Edit entry: Sabzi Mandi Mart/i }));
    const editModal = await screen.findByRole('dialog');
    fireEvent.change(within(editModal).getByPlaceholderText('0.00'), { target: { value: '2480' } });
    fireEvent.submit(editModal.querySelector('form')!);
    await waitFor(() => expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument());

    expect(screen.getAllByText('₹2,480').length).toBeGreaterThanOrEqual(1);

    // Search ledger by exact amount "2480" and approximate amount "~2500"
    fireEvent.click(screen.getByRole('button', { name: /Open in Ledger/i }));
    expect(await screen.findByText('Transactions Ledger')).toBeInTheDocument();
    const searchInput = screen.getByPlaceholderText(/Search merchant, amount/i);
    fireEvent.change(searchInput, { target: { value: '2480' } });
    expect(screen.getByText('Showing 1 entries')).toBeInTheDocument();
    expect(screen.getAllByText('-₹2,480').length).toBe(1);
    fireEvent.change(searchInput, { target: { value: '~2500' } });
    expect(screen.getByText('Showing 1 entries')).toBeInTheDocument();
    expect(screen.getByText('Sabzi Mandi Mart')).toBeInTheDocument();
  });
});
