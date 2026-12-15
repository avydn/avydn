// PII-safe client error reporter (item 11 / issue #4).
// No vendor SDK is bundled yet: when NEXT_PUBLIC_SENTRY_DSN is empty
// (local/test/CI) reporting is a no-op. Never pass chat text, upload
// contents, tokens, or cookies to reportClientError.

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

export function reportClientError(error: unknown): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  void scrubClientError(error);
}
