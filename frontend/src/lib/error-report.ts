// PII-safe client error reporter (item 11 / issue #4, transport: #29).
// When NEXT_PUBLIC_SENTRY_DSN is set, the scrubbed payload is sent to the
// Sentry envelope endpoint with a plain fetch — no vendor SDK is bundled.
// When the DSN is empty/invalid (local/test/CI) reporting is a no-op.
// Never pass chat text, upload contents, tokens, or cookies to
// reportClientError; scrubClientError below is the contract that keeps
// such values out of the payload.

const REDACTED = "[REDACTED]";

const SENSITIVE_KEYS = new Set(
  [
    "authorization",
    "cookie",
    "token",
    "accesstoken",
    "refreshtoken",
    "password",
    "secret",
    "chattext",
    "message",
    "messages",
    "prompt",
    "questiontext",
    "filebuffer",
    "filecontent",
    "base64",
    "uploadcontents",
  ].map((key) => key.toLowerCase()),
);

const JWT_LIKE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]*/g;

export function scrubClientError(input: unknown): unknown {
  if (typeof input === "string") return input.replace(JWT_LIKE, REDACTED);
  if (Array.isArray(input)) return input.map(scrubClientError);
  if (input !== null && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? REDACTED
        : scrubClientError(value);
    }
    return out;
  }
  return input;
}

export interface ParsedSentryDsn {
  key: string;
  host: string;
  projectId: string;
  envelopeUrl: string;
}

/**
 * Parse a Sentry DSN (`https://<key>@<host>[:port][/prefix]/<projectId>`)
 * into its envelope ingestion URL. Returns null for empty/invalid DSNs,
 * which makes reporting a no-op. The DSN is a public client-side value,
 * not a secret.
 */
export function parseSentryDsn(
  dsn: string | undefined,
): ParsedSentryDsn | null {
  if (!dsn) return null;
  let url: URL;
  try {
    url = new URL(dsn.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.username || !url.hostname) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const projectId = segments.pop();
  if (!projectId) return null;
  let key = url.username;
  try {
    key = decodeURIComponent(key);
  } catch {
    // Keep the raw username if it is not valid percent-encoding.
  }
  const prefix = segments.length > 0 ? `/${segments.join("/")}` : "";
  return {
    key,
    host: url.host,
    projectId,
    // Sentry ingest endpoint (SDK getEnvelopeEndpoint): /api/ goes AFTER
    // any self-hosted path prefix and BEFORE the project id (#29 review).
    envelopeUrl: `${url.origin}${prefix}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(key)}&sentry_version=7`,
  };
}

const MAX_EXCEPTION_VALUE_LENGTH = 1000;

function scrubText(value: string): string {
  return String(scrubClientError(value));
}

function truncate(value: string): string {
  return value.length > MAX_EXCEPTION_VALUE_LENGTH
    ? `${value.slice(0, MAX_EXCEPTION_VALUE_LENGTH)}…`
    : value;
}

function exceptionFromError(error: unknown): { type: string; value: string } {
  // Error instances carry name/message as non-enumerable props, so the
  // generic object scrub would drop them; scrub the strings directly
  // (JWT-like redaction) instead. The SENSITIVE_KEYS object contract
  // above is unchanged and applies to plain-object inputs below.
  if (error instanceof Error) {
    return {
      type: truncate(scrubText(error.name) || "Error"),
      value: truncate(
        scrubText(error.message || error.name || "Unknown error"),
      ),
    };
  }
  if (typeof error === "string") {
    return { type: "Error", value: truncate(scrubText(error)) };
  }
  let value: string;
  try {
    value = JSON.stringify(scrubClientError(error)) ?? "Unknown error";
  } catch {
    value = "Unknown error";
  }
  return { type: "Error", value: truncate(scrubText(value)) };
}

function newEventId(): string {
  try {
    const cryptoObj = (
      globalThis as {
        crypto?: { randomUUID?: () => string };
      }
    ).crypto;
    const uuid = cryptoObj?.randomUUID?.();
    if (uuid) return uuid.replace(/-/g, "");
  } catch {
    // Fall through to the Math.random fallback.
  }
  let id = "";
  for (let i = 0; i < 32; i += 1) {
    id += Math.floor(Math.random() * 16).toString(16);
  }
  return id;
}

function byteLength(value: string): number {
  try {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(value).length;
    }
  } catch {
    // Fall through to the char-count fallback.
  }
  return value.length;
}

/**
 * Fire-and-forget: sends the scrubbed error as a Sentry envelope event
 * when a valid NEXT_PUBLIC_SENTRY_DSN is configured. Never throws and
 * never rejects, so it is safe to call from global error handlers.
 */
export function reportClientError(error: unknown): void {
  try {
    const parsed = parseSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);
    if (!parsed) return;
    if (typeof fetch === "undefined") return;

    const eventId = newEventId();
    const event = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: "error",
      exception: { values: [exceptionFromError(error)] },
    };
    // Final string-level scrub: redacts any JWT-like text that ended up
    // in serialized keys/values (envelope ids/hex are unaffected).
    const payload = scrubText(JSON.stringify(event));
    const header = JSON.stringify({
      event_id: eventId,
      sent_at: new Date().toISOString(),
    });
    const itemHeader = JSON.stringify({
      type: "event",
      length: byteLength(payload),
    });
    const body = `${header}\n${itemHeader}\n${payload}`;

    void fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Reporting is best-effort and must never break the app.
  }
}

/**
 * Attach window `error`/`unhandledrejection` listeners that forward to
 * reportClientError. Returns a cleanup that removes both listeners.
 * No-op (with harmless cleanup) when `window` is unavailable (SSR).
 */
export function installGlobalErrorReporting(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onError = (event: ErrorEvent) => {
    reportClientError(event.error ?? event.message);
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    reportClientError(event.reason);
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}
