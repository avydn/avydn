import { describe, expect, it } from "vitest";
import { shouldSkipRefresh } from "./should-skip-refresh";

describe("shouldSkipRefresh", () => {
  it.each([
    "/auth/login",
    "/auth/register",
    "/auth/refresh",
    "/auth/logout",
    "/auth/password",
    "/auth/password/reset",
    "/auth/password/reset/confirm",
    "/auth/email/verify",
  ])("skips refresh for excluded auth path %s", (url) => {
    expect(shouldSkipRefresh(url)).toBe(true);
  });

  it.each([
    "/auth/login?next=/dashboard",
    "/auth/password/reset?x=1",
    "/auth/email/verify?token=abc",
    "/auth/logout#done",
    "/auth/login/#top",
    "/auth/login/?next=/exams",
  ])("ignores query string and hash: %s", (url) => {
    expect(shouldSkipRefresh(url)).toBe(true);
  });

  it.each([
    "/auth/login/",
    "/auth/password/reset/",
    "/auth/email/verify//",
    "/api/v1/auth/login",
    "auth/login",
    "https://api.example.com/api/v1/auth/login",
    "http://localhost:3001/api/v1/auth/refresh?x=1",
    "//api.example.com/api/v1/auth/email/verify?token=abc",
  ])("tolerates prefix, missing leading slash or trailing slash: %s", (url) => {
    expect(shouldSkipRefresh(url)).toBe(true);
  });

  it.each([
    // Substring only, not an exact auth action.
    "/auth/login-history",
    "/auth/passwordless",
    "/auth/email/verification",
    // The excluded substring appears in the query/hash, not the pathname.
    "/exams?next=/auth/login",
    "/exams#/auth/login",
    "/dashboard?returnTo=/auth/password/reset",
    // `email` needs the exact `verify` segment.
    "/auth/email/resend",
    // Not under an auth section at all.
    "/protected",
    "/authors/login",
    "/auth",
    "/auth/",
    "https://api.example.com/api/v1/exams?next=/auth/login",
  ])("does not skip refresh for %s", (url) => {
    expect(shouldSkipRefresh(url)).toBe(false);
  });

  it("stays case-sensitive like the previous substring check", () => {
    expect(shouldSkipRefresh("/Auth/Login")).toBe(false);
    expect(shouldSkipRefresh("/auth/Login")).toBe(false);
    expect(shouldSkipRefresh("/auth/EMAIL/verify")).toBe(false);
  });

  it.each([undefined, null, ""])("handles empty input %s", (url) => {
    expect(shouldSkipRefresh(url)).toBe(false);
  });
});
