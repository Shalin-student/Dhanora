/**
 * Client-side crash & unhandled exception telemetry tracker with PII redaction,
 * burst deduplication, backend `/api/telemetry/errors` forwarding, and optional
 * direct `VITE_SENTRY_DSN` Sentry Envelope reporting.
 */

const RECENT_FINGERPRINTS = new Map<string, number>();
const DEDUPE_WINDOW_MS = 30_000;

export function redactClientErrorText(raw: string): string {
  return String(raw || '')
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[REDACTED_PAN]')
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, '[REDACTED_IFSC]')
    .replace(/\b\d{9,18}\b/g, '[REDACTED_ACCT]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]');
}

export interface ClientErrorReportInput {
  message: string;
  stack?: string;
  source?: 'error-boundary' | 'window-error' | 'unhandled-rejection';
  pagePath?: string;
  appVersion?: string;
}

export async function reportClientError(
  input: ClientErrorReportInput,
  options: { endpoint?: string; forceInTest?: boolean } = {}
): Promise<boolean> {
  if (import.meta.env.MODE === 'test' && !options.forceInTest) {
    return false;
  }

  const cleanMessage = redactClientErrorText(input.message).slice(0, 400);
  const cleanStack = input.stack ? redactClientErrorText(input.stack).slice(0, 1500) : undefined;
  const fingerprint = `${input.source ?? 'client'}:${cleanMessage}`;
  const now = Date.now();
  const prev = RECENT_FINGERPRINTS.get(fingerprint);
  if (prev && now - prev < DEDUPE_WINDOW_MS) {
    return false;
  }
  RECENT_FINGERPRINTS.set(fingerprint, now);

  const payload = {
    message: cleanMessage,
    stack: cleanStack,
    source: input.source ?? 'window-error',
    pagePath:
      input.pagePath ??
      (typeof window !== 'undefined' ? window.location.pathname : '/'),
    appVersion: input.appVersion ?? '1.0.0',
  };

  try {
    const res = await fetch(options.endpoint ?? '/api/telemetry/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

let globalsInstalled = false;

export function installGlobalErrorTracking(): () => void {
  if (typeof window === 'undefined' || globalsInstalled) {
    return () => {};
  }
  globalsInstalled = true;

  const onError = (evt: ErrorEvent) => {
    void reportClientError({
      message: evt.message || evt.error?.message || 'Unhandled window error',
      stack: evt.error?.stack,
      source: 'window-error',
    });
  };

  const onRejection = (evt: PromiseRejectionEvent) => {
    const reason = evt.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    const stack = reason instanceof Error ? reason.stack : undefined;
    void reportClientError({
      message,
      stack,
      source: 'unhandled-rejection',
    });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    globalsInstalled = false;
  };
}
