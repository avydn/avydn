/**
 * PII-safe error-reporting contract (item 11 / issue #4).
 *
 * Never send: access/refresh tokens, cookies, student chat text,
 * or uploaded question contents. Send: 5xx, LLM/OCR/gateway failures,
 * and PII-free frontend errors. The vendor SDK is only loaded when
 * SENTRY_DSN is set; otherwise reporting is a no-op so local/test/CI
 * stay dependency-free.
 */

import { Logger } from '@nestjs/common';

const REDACTED = '[REDACTED]';

const logger = new Logger('ErrorReporting');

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

function scrubError(error: Error): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: error.name,
    // Messages may embed student content, so the contract redacts them.
    message: REDACTED,
  };
  // The first stack line repeats `name: message`; keep only the frames.
  if (error.stack) {
    out.stack = scrubString(error.stack.split('\n').slice(1).join('\n'));
  }
  for (const [key, value] of Object.entries(error)) {
    out[key] = SENSITIVE_KEYS.has(key.toLowerCase())
      ? REDACTED
      : scrubErrorPayload(value);
  }
  return out;
}

export function scrubErrorPayload(input: unknown): unknown {
  if (typeof input === 'string') return scrubString(input);
  if (Array.isArray(input)) return input.map(scrubErrorPayload);
  if (input instanceof Error) return scrubError(input);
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

function resolveStatusCode(error: unknown): number | undefined {
  if (error === null || typeof error !== 'object') return undefined;
  const candidate = error as { statusCode?: unknown; getStatus?: unknown };
  if (
    typeof candidate.statusCode === 'number' &&
    Number.isFinite(candidate.statusCode)
  ) {
    return candidate.statusCode;
  }
  if (typeof candidate.getStatus === 'function') {
    const status = (candidate.getStatus as () => unknown)();
    if (typeof status === 'number' && Number.isFinite(status)) {
      return status;
    }
  }
  return undefined;
}

export function shouldReportError(error: unknown): boolean {
  const status = resolveStatusCode(error);
  if (status !== undefined) {
    return status >= 500;
  }
  const code = resolveErrorCode(error);
  if (code !== undefined) {
    return REPORTABLE_CODES.has(code);
  }
  // Anything unclassified surfaces as HTTP 500 from the global filter.
  return error instanceof Error;
}

function resolveErrorCode(error: unknown): string | undefined {
  if (error === null || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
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
    logger.warn(
      'SENTRY_DSN is set but @sentry/node is not installed; error reporting stays disabled. Install @sentry/node to enable it.',
    );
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
  if (!shouldReportError(error)) {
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
