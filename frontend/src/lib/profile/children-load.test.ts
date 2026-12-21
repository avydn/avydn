import { describe, expect, it, vi } from "vitest";

const fetchMyChildren = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/profile", () => ({ fetchMyChildren }));

import { AuthError, type User } from "@/lib/auth/types";
import {
  CHILDREN_LOAD_FALLBACK_MESSAGE,
  childrenFallbackVisible,
  childrenLoadErrorMessage,
  loadMyChildren,
} from "./children-load";

const child: User = {
  id: "child-1",
  email: "sara@example.com",
  role: "student",
  emailVerified: true,
  profile: { fullName: "سارا محمدی", subjects: [], completed: true },
  createdAt: "2026-01-01T00:00:00.000Z",
};

const API_MESSAGE = "دریافت لیست فرزندان ناموفق بود. دوباره تلاش کنید.";

describe("loadMyChildren (#248)", () => {
  it("returns the children when the request succeeds", async () => {
    fetchMyChildren.mockResolvedValueOnce([child]);

    await expect(loadMyChildren()).resolves.toEqual({
      status: "ready",
      children: [child],
    });
  });

  it("keeps a successful empty response as ready with no children", async () => {
    fetchMyChildren.mockResolvedValueOnce([]);

    await expect(loadMyChildren()).resolves.toEqual({
      status: "ready",
      children: [],
    });
  });

  it("turns a failed request into an error result instead of an empty list", async () => {
    fetchMyChildren.mockRejectedValueOnce(new AuthError("VALIDATION", API_MESSAGE));

    await expect(loadMyChildren()).resolves.toEqual({
      status: "error",
      message: API_MESSAGE,
    });
  });

  it("never throws, even for an unknown rejection", async () => {
    fetchMyChildren.mockRejectedValueOnce(new Error("boom"));

    await expect(loadMyChildren()).resolves.toEqual({
      status: "error",
      message: CHILDREN_LOAD_FALLBACK_MESSAGE,
    });
  });
});

describe("childrenLoadErrorMessage (#248)", () => {
  it("uses the Persian API message from AuthError", () => {
    expect(childrenLoadErrorMessage(new AuthError("VALIDATION", API_MESSAGE))).toBe(
      API_MESSAGE,
    );
  });

  it("falls back to a Persian message for anything else", () => {
    expect(childrenLoadErrorMessage(new Error("boom"))).toBe(
      CHILDREN_LOAD_FALLBACK_MESSAGE,
    );
    expect(childrenLoadErrorMessage(undefined)).toBe(
      CHILDREN_LOAD_FALLBACK_MESSAGE,
    );
  });
});

describe("childrenFallbackVisible (#248)", () => {
  it("always shows a stored error, even before ready or with children", () => {
    expect(childrenFallbackVisible({ error: API_MESSAGE, ready: false, count: 0 })).toBe(true);
    expect(childrenFallbackVisible({ error: API_MESSAGE, ready: true, count: 2 })).toBe(true);
  });

  it("shows the empty state only after a successful empty load", () => {
    expect(childrenFallbackVisible({ error: null, ready: true, count: 0 })).toBe(true);
    expect(childrenFallbackVisible({ error: null, ready: false, count: 0 })).toBe(false);
    expect(childrenFallbackVisible({ error: null, ready: true, count: 1 })).toBe(false);
  });
});
