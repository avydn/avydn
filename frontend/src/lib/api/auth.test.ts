import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  api: { post: mocks.post },
  getApiErrorCode: () => undefined,
  getApiErrorMessage: () => undefined,
  tokensToSession: vi.fn(),
}));

vi.mock("@/lib/auth/storage", () => ({
  readSession: () => ({ refreshToken: "refresh-1" }),
  writeSession: vi.fn(),
}));

import { logoutApi } from "./auth";
import { AuthError } from "@/lib/auth/types";

describe("logoutApi (#42)", () => {
  beforeEach(() => {
    mocks.post.mockReset();
  });

  it("resolves when the server revokes the refresh token", async () => {
    mocks.post.mockResolvedValueOnce({ data: { ok: true } });

    await expect(logoutApi()).resolves.toBeUndefined();
    expect(mocks.post).toHaveBeenCalledWith("/auth/logout", {
      refreshToken: "refresh-1",
    });
  });

  it("rejects with the retry hint when the revoke request fails", async () => {
    mocks.post.mockRejectedValue(new Error("network down"));

    const caught = await logoutApi().catch((error: unknown) => error);

    expect(caught).toBeInstanceOf(AuthError);
    expect((caught as Error).message).toBe(
      "خروج از حساب ناموفق بود. دوباره تلاش کنید.",
    );
  });
});
