import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  installGlobalErrorReporting,
  parseSentryDsn,
  reportClientError,
  scrubClientError,
} from "./error-report";

const VALID_DSN = "https://publickey123@sentry.example.com/42";
const JWT_LIKE =
  "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart";

let fetchMock: ReturnType<typeof vi.fn>;

function lastFetchCall(): [string, RequestInit] {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return [url, init];
}

function parseEnvelope(body: string) {
  const [headerLine, itemLine, payload] = body.split("\n");
  return {
    header: JSON.parse(headerLine) as { event_id: string },
    item: JSON.parse(itemLine) as { type: string; length: number },
    payload: payload as string,
    event: JSON.parse(payload) as {
      event_id: string;
      timestamp: number;
      platform: string;
      level: string;
      exception: { values: Array<{ type: string; value: string }> };
    },
  };
}

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
});

describe("scrubClientError (existing contract, untouched)", () => {
  it("redacts sensitive keys and JWT-like strings", () => {
    const scrubbed = scrubClientError({
      authorization: "Bearer abc",
      nested: { token: "secret-token", note: `leaked ${JWT_LIKE}` },
    }) as { authorization: string; nested: { token: string; note: string } };
    expect(scrubbed.authorization).toBe("[REDACTED]");
    expect(scrubbed.nested.token).toBe("[REDACTED]");
    expect(scrubbed.nested.note).toBe("leaked [REDACTED]");
  });
});

describe("parseSentryDsn (#29)", () => {
  it("parses the canonical DSN form into an envelope URL", () => {
    expect(parseSentryDsn(VALID_DSN)).toEqual({
      key: "publickey123",
      host: "sentry.example.com",
      projectId: "42",
      envelopeUrl:
        "https://sentry.example.com/api/42/envelope/?sentry_key=publickey123&sentry_version=7",
    });
  });

  it("keeps port and path prefix, with /api/ after the prefix (#29 review)", () => {
    const parsed = parseSentryDsn("https://key@host:9000/prefix/123");
    expect(parsed?.projectId).toBe("123");
    expect(parsed?.envelopeUrl).toBe(
      "https://host:9000/prefix/api/123/envelope/?sentry_key=key&sentry_version=7",
    );
  });

  it.each([
    undefined,
    "",
    "not-a-url",
    "ftp://key@host/1",
    "https://host/1", // no public key
    "https://key@host/", // no project id
    "https://key@/1", // no host
  ])("returns null for invalid DSN %j", (dsn) => {
    expect(parseSentryDsn(dsn)).toBeNull();
  });
});

describe("reportClientError transport (#29)", () => {
  it("sends a scrubbed Sentry envelope when DSN is set", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    reportClientError(new Error("boom"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = lastFetchCall();
    expect(url).toBe(
      "https://sentry.example.com/api/42/envelope/?sentry_key=publickey123&sentry_version=7",
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "Content-Type": "application/x-sentry-envelope",
    });

    const { header, item, payload, event } = parseEnvelope(String(init.body));
    expect(header.event_id).toMatch(/^[a-f0-9]{32}$/);
    expect(item.type).toBe("event");
    expect(item.length).toBe(new TextEncoder().encode(payload).length);
    expect(event.event_id).toBe(header.event_id);
    expect(event.platform).toBe("javascript");
    expect(event.level).toBe("error");
    expect(Math.abs(event.timestamp - Date.now() / 1000)).toBeLessThan(60);
    expect(event.exception.values).toHaveLength(1);
    expect(event.exception.values[0]).toMatchObject({
      type: "Error",
      value: "boom",
    });
  });

  it("is a no-op without DSN and never calls fetch", () => {
    reportClientError(new Error("boom"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is a no-op for malformed DSN", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = "not-a-dsn";
    reportClientError(new Error("boom"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never leaks sensitive values from a polluted object", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    reportClientError({
      authorization: "Bearer SUPER-SECRET-AUTH",
      cookie: "session=SUPER-SECRET-COOKIE",
      token: "SUPER-SECRET-TOKEN",
      nested: { message: "private chat text", password: "SUPER-SECRET-PW" },
      note: `jwt ${JWT_LIKE}`,
    });

    const [, init] = lastFetchCall();
    const body = String(init.body);
    for (const secret of [
      "SUPER-SECRET-AUTH",
      "SUPER-SECRET-COOKIE",
      "SUPER-SECRET-TOKEN",
      "SUPER-SECRET-PW",
      "private chat text",
      JWT_LIKE,
    ]) {
      expect(body).not.toContain(secret);
    }
    expect(body).toContain("[REDACTED]");
  });

  it("scrubs JWT-like text inside Error messages", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    reportClientError(new Error(`failed with ${JWT_LIKE}`));
    const [, init] = lastFetchCall();
    const { event } = parseEnvelope(String(init.body));
    expect(event.exception.values[0].value).toBe("failed with [REDACTED]");
  });

  it("counts multibyte (Persian) payload bytes, not chars, in item length (#29 review)", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    reportClientError(new Error("خطای نمونه"));
    const [, init] = lastFetchCall();
    const { item, payload, event } = parseEnvelope(String(init.body));
    const byteLength = new TextEncoder().encode(payload).length;
    expect(byteLength).toBeGreaterThan(payload.length);
    expect(item.length).toBe(byteLength);
    expect(event.exception.values[0].value).toBe("خطای نمونه");
  });

  it("never throws when fetch rejects", async () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    fetchMock.mockRejectedValue(new Error("network down"));
    expect(() => reportClientError(new Error("boom"))).not.toThrow();
    // Flush the fire-and-forget rejection handler.
    await Promise.resolve();
  });

  it("never throws on odd inputs (null, circular, undefined)", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    expect(() => {
      reportClientError(null);
      reportClientError(undefined);
      reportClientError(circular);
    }).not.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("is a no-op when fetch is unavailable", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    vi.stubGlobal("fetch", undefined);
    expect(() => reportClientError(new Error("boom"))).not.toThrow();
  });
});

describe("installGlobalErrorReporting (#29)", () => {
  function fakeWindow() {
    const handlers = new Map<string, Set<(...args: never[]) => void>>();
    const removed: string[] = [];
    return {
      handlers,
      removed,
      window: {
        addEventListener(type: string, fn: (...args: never[]) => void) {
          if (!handlers.has(type)) handlers.set(type, new Set());
          handlers.get(type)!.add(fn);
        },
        removeEventListener(type: string, fn: (...args: never[]) => void) {
          removed.push(type);
          handlers.get(type)?.delete(fn);
        },
        dispatch(type: string, event: unknown) {
          handlers.get(type)?.forEach((fn) => fn(event as never));
        },
      },
    };
  }

  it("wires error + unhandledrejection to reportClientError and cleans up", () => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = VALID_DSN;
    const fake = fakeWindow();
    vi.stubGlobal("window", fake.window);

    const cleanup = installGlobalErrorReporting();
    expect(fake.handlers.get("error")).toHaveLength(1);
    expect(fake.handlers.get("unhandledrejection")).toHaveLength(1);

    fake.window.dispatch("error", {
      error: new Error("window boom"),
      message: "window boom",
    });
    fake.window.dispatch("unhandledrejection", {
      reason: new Error("promise boom"),
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const values = fetchMock.mock.calls.map(([, init]) =>
      parseEnvelope(String((init as RequestInit).body)).event.exception
        .values[0].value,
    );
    expect(values).toEqual(["window boom", "promise boom"]);

    cleanup();
    expect(fake.removed.sort()).toEqual(["error", "unhandledrejection"]);
    fake.window.dispatch("error", { error: new Error("after cleanup") });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns a harmless cleanup when window is undefined (SSR/node)", () => {
    vi.stubGlobal("window", undefined);
    const cleanup = installGlobalErrorReporting();
    expect(() => cleanup()).not.toThrow();
  });
});
