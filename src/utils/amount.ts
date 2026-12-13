import type { AppLanguage } from '../types/finance';

const GUJARATI_DIGITS = '૦૧૨૩૪૫૬૭૮૯';

/**
 * Normalizes Gujarati (૦-૯) and Devanagari (०-९) numerals into ASCII digits.
 */
export function normalizeIndicDigits(raw: string): string {
  return raw
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(GUJARATI_DIGITS.indexOf(ch)))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

/**
 * Parses Indian & Gujarati shorthand monetary strings like
 * "25L", "1.5Cr", "50k", "₹2,50,000", "૫૦૦", "૨ લાખ", "૧.૫ કરોડ", "૫૦ હજાર"
 * into numeric amounts. Returns NaN if invalid.
 */
export function parseAmountShorthand(raw: string): number {
  const normalized = normalizeIndicDigits(String(raw ?? ''))
    .trim()
    .replace(/^rs\.?\s*/i, '')
    .replace(/[₹$,\s]/g, '')
    .toLowerCase();
  if (!normalized) return Number.NaN;
  const match = /^(-?\d+(?:\.\d+)?)(cr|crore|કરોડ|l|lac|lakh|લાખ|k|હજાર)?$/.exec(normalized);
  if (!match) return Number.NaN;
  const num = Number.parseFloat(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num)) return Number.NaN;
  if (unit === 'cr' || unit === 'crore' || unit === 'કરોડ') {
    return Number((num * 10000000).toFixed(2));
  }
  if (unit === 'l' || unit === 'lac' || unit === 'lakh' || unit === 'લાખ') {
    return Number((num * 100000).toFixed(2));
  }
  if (unit === 'k' || unit === 'હજાર') {
    return Number((num * 1000).toFixed(2));
  }
  return num;
}

export function formatIndianScaleHint(amount: number, language: AppLanguage = 'en'): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const abs = Math.abs(amount);
  if (abs >= 10000000) {
    const v = (abs / 10000000).toFixed(2);
    return language === 'gu' ? `${v} કરોડ` : `${v} Crore`;
  }
  if (abs >= 100000) {
    const v = (abs / 100000).toFixed(2);
    return language === 'gu' ? `${v} લાખ` : `${v} Lakh`;
  }
  if (abs >= 1000) {
    const v = (abs / 1000).toFixed(1);
    return language === 'gu' ? `${v} હજાર` : `${v} Thousand`;
  }
  return '';
}
