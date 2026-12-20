import { describe, expect, it } from "vitest";
import { chatErrorState } from "./error-state";
import { resolveQuotaBannerState } from "./quota-banner";
import { ChatError, type DailyUsage } from "./types";

const freeAtLimit: DailyUsage = {
  date: "2026-12-18",
  used: 10,
  limit: 10,
  planCode: "free",
  status: "free",
};

describe("chatErrorState (#193)", () => {
  it("keeps a ChatError's message and code together", () => {
    expect(
      chatErrorState(
        new ChatError("LLM_UNAVAILABLE", "پاسخ معلم هوشمند کامل نشد."),
        "ارسال پیام ناموفق بود.",
      ),
    ).toEqual({
      message: "پاسخ معلم هوشمند کامل نشد.",
      code: "LLM_UNAVAILABLE",
    });
  });

  it("replaces a DAILY_LIMIT code when a later failure reuses the slot", () => {
    const quota = chatErrorState(
      new ChatError("DAILY_LIMIT", "سهمیه امروز تمام شد."),
      "سهمیه امروز تمام شد.",
    );
    expect(
      resolveQuotaBannerState({
        usage: freeAtLimit,
        error: quota.message,
        errorCode: quota.code,
      }).showError,
    ).toBe(false);

    // Rename/archive/load-more failures write to the same slot: the old code
    // must not survive and hide the new message behind the quota notice.
    const rename = chatErrorState(
      new Error("network"),
      "تغییر نام ناموفق بود. دوباره تلاش کنید.",
    );
    expect(rename.code).toBeNull();
    expect(
      resolveQuotaBannerState({
        usage: freeAtLimit,
        error: rename.message,
        errorCode: rename.code,
      }),
    ).toEqual({ quota: "dailyLimitFree", showError: true });
  });
});
