import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/lib/auth/types";

const mocks = vi.hoisted(() => ({
  logoutApi: vi.fn(),
  clearSession: vi.fn(),
}));

vi.mock("@/lib/api/auth", () => ({
  loginApi: vi.fn(),
  logoutApi: mocks.logoutApi,
  registerApi: vi.fn(),
  requestPasswordResetApi: vi.fn(),
  resendVerificationApi: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ refreshAccessToken: vi.fn() }));
vi.mock("@/lib/api/profile", () => ({
  fetchMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}));
vi.mock("@/lib/auth/storage", () => ({
  clearSession: mocks.clearSession,
  patchSessionUser: vi.fn(),
  readSession: vi.fn(),
}));

import { useAuthStore } from "./auth-store";

const session = {
  token: "access-1",
  refreshToken: "refresh-1",
  expiresAt: Date.now() + 60_000,
  user: {
    id: "u1",
    email: "student@example.com",
    role: "student",
    emailVerified: true,
    profile: { fullName: "دانش‌آموز تست", subjects: ["math"], completed: true },
    createdAt: "2026-01-01T00:00:00.000Z",
  },
} satisfies Session;

describe("auth store logout (#42)", () => {
  beforeEach(() => {
    mocks.logoutApi.mockReset();
    mocks.clearSession.mockReset();
    useAuthStore.setState({
      status: "authenticated",
      session,
      user: session.user,
    });
  });

  it("keeps the session and rejects when the server revoke fails", async () => {
    mocks.logoutApi.mockRejectedValue(new Error("network down"));

    await expect(useAuthStore.getState().logout()).rejects.toThrow("network down");

    expect(mocks.clearSession).not.toHaveBeenCalled();
    expect(useAuthStore.getState().session).toBe(session);
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("clears the local session only after a successful revoke", async () => {
    mocks.logoutApi.mockResolvedValue(undefined);

    await useAuthStore.getState().logout();

    expect(mocks.clearSession).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().session).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });
});
