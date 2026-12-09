export interface StructuredLogEntry {
  timestamp: string;
  level: string;
  service: string;
  environment: string;
  engine: string;
  requestId: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  householdId?: string;
  errorCode?: string;
  message?: string;
}

export interface ParsedSentryDsn {
  dsn: string;
  publicKey: string;
  host: string;
  projectId: string;
  envelopeUrl: string;
}

export interface MetricsSnapshot {
  engine: string;
  uptimeSeconds: number;
  totalRequests: number;
  statusBuckets: { '2xx': number; '3xx': number; '4xx': number; '5xx': number };
  clientCrashReports: number;
  latency: {
    samples: number;
    p50Ms: number;
    p95Ms: number;
    maxMs: number;
  };
  recentErrors: Array<Record<string, unknown>>;
  timestamp: string;
}

export interface MetricsCollector {
  recordRequest: (input: {
    requestId?: string;
    method?: string;
    path?: string;
    status?: number;
    durationMs?: number;
    errorCode?: string | null;
  }) => void;
  recordClientError: (input: {
    requestId?: string;
    message?: string;
    stack?: string | null;
    pagePath?: string | null;
    appVersion?: string | null;
    userAgent?: string | null;
  }) => Record<string, unknown>;
  getSnapshot: () => MetricsSnapshot;
}

export function resolveRequestId(incomingHeader?: string | null): string;
export function redactTelemetryText(input: unknown): string;
export function buildStructuredLogEntry(input: Record<string, unknown>): StructuredLogEntry;
export function shouldEmitConsoleLogs(env?: Record<string, unknown>): boolean;
export function emitStructuredLog(
  entry: Record<string, unknown>,
  env?: Record<string, unknown>,
  sink?: (line: string) => void
): StructuredLogEntry;
export function parseSentryDsn(dsn?: string | null): ParsedSentryDsn | null;
export function forwardToSentryEnvelope(input: {
  dsn?: string | null;
  environment?: string;
  release?: string;
  event: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}): Promise<{ sent: boolean; status?: number; reason?: string; eventId?: string }>;
export function createMetricsCollector(engine?: string): MetricsCollector;
