/**
 * PII-safe error-reporting contract (item 11 / issue #4).
 *
 * Never send: access/refresh tokens, cookies, student chat text,
 * or uploaded question contents. Send: 5xx, LLM/OCR/gateway failures,
 * and PII-free frontend errors. The vendor SDK is only loaded when
 * SENTRY_DSN is set; otherwise reporting is a no-op so local/test/CI
 * stay dependency-free.
 */

const REDACTED = '[REDACTED]';

const SENSITIVE_KEYS = new Set(
  [
    'authorization',
    'cookie',
    'set-cookie',
    'token',
    'accesstoken',
    'refreshtoken',
    'password',
    'secret',
    'apikey',
    'api_key',
    // Student content that must never leave the app in an error payload.
    'chattext',
    'message',
    'messages',
    'prompt',
    'questiontext',
    'filebuffer',
    'filecontent',
    'base64',
    'uploadcontents',
  ].map((key) => key.toLowerCase()),
);

const JWT_LIKE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]*/g;

function scrubString(value: string): string {
  return value.replace(JWT_LIKE, REDACTED);
}

export function scrubErrorPayload(input: unknown): unknown {
  if (typeof input === 'string') return scrubString(input);
  if (Array.isArray(input)) return input.map(scrubErrorPayload);
  if (input !== null && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? REDACTED
        : scrubErrorPayload(value);
    }
    return out;
  }
  return input;
}

const REPORTABLE_CODES = new Set([
  'LLM_UNAVAILABLE',
  'OCR_FAILED',
  'GATEWAY_FAILED',
  'PAYMENT_GATEWAY_FAILED',
]);

export function shouldReportError(error: {
  statusCode?: number;
  code?: string;
}): boolean {
  if (
    typeof error.statusCode === 'number' &&
    Number.isFinite(error.statusCode) &&
    error.statusCode >= 500
  ) {
    return true;
  }
  return typeof error.code === 'string' && REPORTABLE_CODES.has(error.code);
}

export function initErrorReporting(options: {
  dsn: string;
  environment: string;
}): boolean {
  if (!options.dsn) return false;
  let vendor: {
    init(config: unknown): void;
    captureException(error: unknown): void;
  };
  try {
    // Optional vendor: @sentry/node is only installed where a DSN exists.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    vendor = require('@sentry/node') as {
      init(config: unknown): void;
      captureException(error: unknown): void;
    };
  } catch {
    return false;
  }
  vendor.init({
    dsn: options.dsn,
    environment: options.environment,
    beforeSend: (event: unknown) => scrubErrorPayload(event),
  });
  return true;
}

export function reportError(error: unknown): void {
  if (!shouldReportError(error as { statusCode?: number; code?: string })) {
    return;
  }
  try {
    // Optional vendor: @sentry/node is only installed where a DSN exists.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vendor = require('@sentry/node') as {
      captureException(error: unknown): void;
    };
    vendor.captureException(scrubErrorPayload(error));
  } catch {
    // Reporting is best-effort and never breaks the request path.
  }
}
