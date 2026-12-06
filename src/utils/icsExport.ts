import type {
  AppLanguage,
  CurrencyCode,
  InsurancePolicy,
  RecurrenceFrequency,
  RecurringRule,
} from '../types/finance';
import { formatMoney } from './currency';

function escapeIcsText(val: string): string {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDate(isoDate: string): string {
  const clean = String(isoDate || '').slice(0, 10).replace(/-/g, '');
  return /^\d{8}$/.test(clean) ? clean : new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

function nextDayIcsDate(isoDate: string): string {
  const clean = String(isoDate || '').slice(0, 10);
  const dt = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return toIcsDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replace(/-/g, '');
}

function mapFrequencyToRrule(freq: RecurrenceFrequency): string {
  switch (freq) {
    case 'weekly':
      return 'FREQ=WEEKLY;INTERVAL=1';
    case 'biweekly':
      return 'FREQ=WEEKLY;INTERVAL=2';
    case 'monthly':
      return 'FREQ=MONTHLY;INTERVAL=1';
    case 'quarterly':
      return 'FREQ=MONTHLY;INTERVAL=3';
    case 'yearly':
      return 'FREQ=YEARLY;INTERVAL=1';
  }
}

function buildDtstamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function buildAlarms(summary: string): string[] {
  const escaped = escapeIcsText(summary);
  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P3D',
    `DESCRIPTION:${escaped} (3 days reminder)`,
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:${escaped} (Due tomorrow)`,
    'END:VALARM',
  ];
}

/**
 * Generates an RFC-5545 .ics calendar file for active recurring bills & income schedules.
 * Works offline with Google Calendar, Apple Calendar, and Outlook.
 */
export function buildBillsIcsCalendar(
  rules: RecurringRule[],
  householdName: string,
  baseCurrency: CurrencyCode,
  language: AppLanguage = 'en'
): string {
  const dtstamp = buildDtstamp();
  const active = rules.filter((r) => r.isActive);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dhanora//Family Finance Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${householdName} — Dhanora Bills`)}`,
  ];

  for (const rule of active) {
    const amtText = formatMoney(rule.amount, rule.currency || baseCurrency, false);
    const prefix =
      rule.type === 'income'
        ? language === 'gu'
          ? 'આવક'
          : 'Income'
        : language === 'gu'
        ? 'બિલ'
        : 'Bill Due';
    const summary = `${prefix}: ${rule.title} (${amtText})`;
    const description =
      language === 'gu'
        ? `ધનોરા પરિવાર નિયમિત શેડ્યૂલ (${householdName}) · રકમ: ${amtText}`
        : `Dhanora recurring schedule (${householdName}) · Amount: ${amtText}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:dhanora-bill-${escapeIcsText(rule.id)}@dhanora.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(rule.nextDueDate)}`,
      `DTEND;VALUE=DATE:${nextDayIcsDate(rule.nextDueDate)}`,
      `RRULE:${mapFrequencyToRrule(rule.frequency)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      ...buildAlarms(summary),
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Generates an RFC-5545 .ics calendar file for annual insurance policy renewals.
 */
export function buildInsuranceRenewalsIcsCalendar(
  policies: InsurancePolicy[],
  householdName: string,
  baseCurrency: CurrencyCode,
  language: AppLanguage = 'en'
): string {
  const dtstamp = buildDtstamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dhanora//Family Safety Vault//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${householdName} — Insurance Renewals`)}`,
  ];

  for (const pol of policies) {
    const premText = formatMoney(pol.annualPremium, pol.currency || baseCurrency, false);
    const coverText = formatMoney(pol.coverAmount, pol.currency || baseCurrency, false);
    const summary =
      language === 'gu'
        ? `વીમા રિન્યૂઅલ: ${pol.name} (${premText})`
        : `Insurance Renewal: ${pol.name} (${premText})`;
    const desc =
      language === 'gu'
        ? `કંપની: ${pol.insurer} · કવર: ${coverText} · વાર્ષિક પ્રીમિયમ: ${premText}${pol.nomineeName ? ` · નોમિની: ${pol.nomineeName}` : ''}`
        : `Insurer: ${pol.insurer} · Cover: ${coverText} · Annual Premium: ${premText}${pol.nomineeName ? ` · Nominee: ${pol.nomineeName}` : ''}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:dhanora-policy-${escapeIcsText(pol.id)}@dhanora.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(pol.renewalDate)}`,
      `DTEND;VALUE=DATE:${nextDayIcsDate(pol.renewalDate)}`,
      'RRULE:FREQ=YEARLY;INTERVAL=1',
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      ...buildAlarms(summary),
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
