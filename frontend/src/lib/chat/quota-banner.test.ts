import { describe, expect, it } from "vitest";
import { resolveQuotaBannerState } from "./quota-banner";
import type { DailyUsage } from "./types";

const TURN_ERROR = "ارسال پیام ناموفق بود. دوباره تلاش کنید.";

const freeUsage = (overrides: Partial<DailyUsage> = {}): DailyUsage => ({
  date: "2026-12-18",
  used: 3,
  limit: 10,
  planCode: "free",
  status: "free",
  ...overrides,
});

const paidUsage = (overrides: Partial<DailyUsage> = {}): DailyUsage => ({
  date: "2026-12-18",
  used: 3,
  limit: 50,
  planCode: "student_monthly",
  status: "active",
  endsAt: "2027-01-18T00:00:00.000Z",
  ...overrides,
});

describe("resolveQuotaBannerState (#127)", () => {
  it("renders nothing for a normal state", () => {
    expect(
      resolveQuotaBannerState({ usage: freeUsage(), error: null, errorCode: null }),
    ).toEqual({ quota: null, showError: false });
  });

  it("shows the expired notice and keeps the turn error", () => {
    expect(
      resolveQuotaBannerState({
        usage: paidUsage({ status: "expired", used: 0 }),
        error: "ارسال پیام ناموفق بود. دوباره تلاش کنید.",
        errorCode: null,
      }),
    ).toEqual({ quota: "expired", showError: true });
  });

  it("prefers expired over expiring soon and daily limit", () => {
    expect(
      resolveQuotaBannerState({
        usage: paidUsage({ status: "expired", expiringSoon: true, used: 50, limit: 50 }),
        error: null,
        errorCode: "DAILY_LIMIT",
      }).quota,
    ).toBe("expired");
  });

  it("shows expiring soon before the daily limit notice", () => {
    expect(
      resolveQuotaBannerState({
        usage: paidUsage({ expiringSoon: true, used: 50, limit: 50 }),
        error: null,
        errorCode: null,
      }).quota,
    ).toBe("expiringSoon");
  });

  it("shows the free daily-limit notice when the limit is reached", () => {
    expect(
      resolveQuotaBannerState({
        usage: freeUsage({ used: 10, limit: 10 }),
        error: null,
        errorCode: null,
      }).quota,
    ).toBe("dailyLimitFree");
  });

  it("shows the paid daily-limit notice when the limit is reached", () => {
    expect(
      resolveQuotaBannerState({
        usage: paidUsage({ used: 50, limit: 50 }),
        error: null,
        errorCode: null,
      }).quota,
    ).toBe("dailyLimitPaid");
  });

  it("treats a DAILY_LIMIT turn error as a quota notice even below the limit", () => {
    expect(
      resolveQuotaBannerState({
        usage: freeUsage({ used: 1, limit: 10 }),
        error: "سهمیه امروز تمام شد.",
        errorCode: "DAILY_LIMIT",
      }),
    ).toEqual({ quota: "dailyLimitFree", showError: false });
  });

  it("lets the quota banner replace the turn error for DAILY_LIMIT (#193)", () => {
    expect(
      resolveQuotaBannerState({
        usage: paidUsage({ used: 10, limit: 50 }),
        error: "سهمیه امروز تمام شد.",
        errorCode: "DAILY_LIMIT",
      }).showError,
    ).toBe(false);
  });

  it("ignores an unrelated error code when computing the daily limit (#193)", () => {
    expect(
      resolveQuotaBannerState({
        usage: freeUsage({ used: 1, limit: 10 }),
        error: TURN_ERROR,
        errorCode: "LLM_UNAVAILABLE",
      }),
    ).toEqual({ quota: null, showError: true });
  });

  it("keeps a turn error visible without any quota notice", () => {
    expect(
      resolveQuotaBannerState({
        usage: freeUsage(),
        error: "پاسخ معلم هوشمند کامل نشد.",
        errorCode: "LLM_UNAVAILABLE",
      }),
    ).toEqual({ quota: null, showError: true });
  });

  it("keeps the error when usage is unknown", () => {
    expect(
      resolveQuotaBannerState({ usage: null, error: "خطا", errorCode: null }),
    ).toEqual({ quota: null, showError: true });
  });
});
