import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session, User } from "./types";
import {
  clearSession,
  patchSessionUser,
  readSession,
  subscribeSession,
  writeSession,
} from "./storage";

const SESSION_KEY = "novis.auth.session";

const user: User = {
  id: "u1",
  email: "student@example.com",
  role: "student",
  emailVerified: true,
  profile: { fullName: "دانش‌آموز تست", subjects: ["math"], completed: true },
  createdAt: "2026-01-01T00:00:00.000Z",
};

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    token: "access-1",
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 60_000,
    user,
    ...overrides,
  };
}

describe("auth session storage", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    vi.stubGlobal("document", { cookie: "" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null when nothing is stored", () => {
    expect(readSession()).toBeNull();
  });

  it("round-trips a written session and sets the soft cookie", () => {
    const session = makeSession();
    writeSession(session);
    expect(readSession()).toEqual(session);
    expect(document.cookie).toContain("novis_session=1");
  });

  it("rejects corrupt JSON and incomplete sessions", () => {
    store.set(SESSION_KEY, "{not-json");
    expect(readSession()).toBeNull();

    store.set(SESSION_KEY, JSON.stringify({ token: "only-access" }));
    expect(readSession()).toBeNull();
    expect(store.has(SESSION_KEY)).toBe(false);
  });

  it("notifies subscribers on write/clear and stops after unsubscribe", () => {
    const seen: Array<Session | null> = [];
    const unsubscribe = subscribeSession((s) => seen.push(s));

    writeSession(makeSession());
    clearSession();
    unsubscribe();
    writeSession(makeSession());

    expect(seen).toHaveLength(2);
    expect(seen[0]?.token).toBe("access-1");
    expect(seen[1]).toBeNull();
    // The post-unsubscribe write still persisted; only notification stopped.
    expect(readSession()?.token).toBe("access-1");
  });

  it("patches the user onto the stored session", () => {
    writeSession(makeSession());
    const updated = { ...user, email: "new@example.com" };
    const next = patchSessionUser(updated);
    expect(next?.user.email).toBe("new@example.com");
    expect(readSession()?.user.email).toBe("new@example.com");
  });

  it("returns null from patchSessionUser without a session", () => {
    expect(patchSessionUser(user)).toBeNull();
  });
});
