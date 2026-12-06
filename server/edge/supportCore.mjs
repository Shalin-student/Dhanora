/**
 * Shared support case redaction and opaque reference helpers
 * used identically by Node SQLite and Cloudflare D1 stores.
 */

export function generateSupportRefCode(randomHexFn) {
  const suffix = String(randomHexFn(3)).toUpperCase();
  return `SUP-${suffix}`;
}

export function redactSupportMessage(rawMessage) {
  let text = String(rawMessage || '').trim();
  if (!text) return '';

  // Email addresses & UPI handles
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+(?:\.[A-Z]{2,})?/gi, '[REDACTED_HANDLE]');
  // Indian PAN (ABCDE1234F)
  text = text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, '[REDACTED_ID]');
  // IFSC codes (SBIN0001234)
  text = text.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, '[REDACTED_IFSC]');
  // Aadhaar-like 12-digit sequences (spaced/dashed/contiguous)
  text = text.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID]');
  // Card numbers / bank account numbers (8 to 19 digits with optional spaces/dashes)
  text = text.replace(/\b(?:\d[\s-]?){8,19}\d\b/g, '[REDACTED_ACCOUNT]');
  // Indian mobile numbers (+91 / 10-digit starting 6-9)
  text = text.replace(/(?:\+?91[\s-]?)?\b[6-9]\d{9}\b/g, '[REDACTED_PHONE]');
  // Explicit sensitive label-value pairs (nominee, password, pin, otp, cvv, account no)
  text = text.replace(
    /\b(nominee|password|passphrase|pin|otp|cvv|a\/c|acct|account)\s*[:=-]?\s*([^\n,;]{2,40})/gi,
    (_m, label) => `${label}: [REDACTED]`
  );

  return text.slice(0, 4000);
}
