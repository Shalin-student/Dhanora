import type { AppLanguage, CurrencyCode } from '../types/finance';
import { formatMoney } from './currency';

export interface MonthlyDigestInput {
  householdName: string;
  monthLabel: string;
  currency: CurrencyCode;
  privacyMode: boolean;
  language: AppLanguage;
  income: number;
  expense: number;
  netSavings: number;
  savingsRate: number;
  topCategories: Array<{ icon: string; name: string; spent: number }>;
  upcomingBillsCount: number;
  pendingCount: number;
}

/**
 * Formats a clean, calm English or Gujarati household monthly digest
 * ready to paste into WhatsApp, Signal, SMS, or family email.
 */
export function formatMonthlyFamilyDigest(input: MonthlyDigestInput): string {
  const fmt = (val: number) => formatMoney(val, input.currency, input.privacyMode);
  const topLines = input.topCategories
    .slice(0, 3)
    .map((c, idx) => `${idx + 1}. ${c.icon} ${c.name}: ${fmt(c.spent)}`)
    .join('\n');

  if (input.language === 'gu') {
    const lines = [
      `📒 *${input.householdName} — ${input.monthLabel} માસિક સારાંશ (Dhanora ધનોરા)*`,
      '',
      `• આ મહિનાની આવક: ${fmt(input.income)}`,
      `• આ મહિનાનો ખર્ચ: ${fmt(input.expense)}`,
      `• ચોખ્ખી બચત: ${input.netSavings >= 0 ? '+' : ''}${fmt(input.netSavings)} (${input.savingsRate}%)`,
    ];
    if (topLines) {
      lines.push('', '🏷️ *મુખ્ય ખર્ચ શ્રેણીઓ:*', topLines);
    }
    if (input.pendingCount > 0 || input.upcomingBillsCount > 0) {
      lines.push(
        '',
        `🔔 બાકી નોંધો: ${input.pendingCount} · આગામી 14 દિવસમાં બિલ: ${input.upcomingBillsCount}`
      );
    }
    if (input.privacyMode) {
      lines.push('', '🔒 (ગોપનીયતા મોડ ચાલુ હોવાથી રકમો છુપાયેલી છે)');
    }
    return lines.join('\n');
  }

  const lines = [
    `📒 *${input.householdName} — ${input.monthLabel} Summary (Dhanora)*`,
    '',
    `• Money In: ${fmt(input.income)}`,
    `• Money Out: ${fmt(input.expense)}`,
    `• Remaining Balance: ${input.netSavings >= 0 ? '+' : ''}${fmt(input.netSavings)} (${input.savingsRate}% saved)`,
  ];
  if (topLines) {
    lines.push('', '🏷️ *Top Spending Categories:*', topLines);
  }
  if (input.pendingCount > 0 || input.upcomingBillsCount > 0) {
    lines.push(
      '',
      `🔔 Pending entries: ${input.pendingCount} · Bills due in 14 days: ${input.upcomingBillsCount}`
    );
  }
  if (input.privacyMode) {
    lines.push('', '🔒 (Privacy Mode is active — amounts are masked)');
  }
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
