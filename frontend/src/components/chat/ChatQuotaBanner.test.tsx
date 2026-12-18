import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChatQuotaBanner } from "./ChatQuotaBanner";
import type { DailyUsage } from "@/lib/chat/types";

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

const TURN_ERROR = "ارسال پیام ناموفق بود. دوباره تلاش کنید.";

function render(overrides: Partial<Parameters<typeof ChatQuotaBanner>[0]> = {}) {
  return renderToStaticMarkup(
    <ChatQuotaBanner
      usage={freeUsage()}
      error={null}
      errorCode={null}
      {...overrides}
    />,
  );
}

describe("ChatQuotaBanner (#127)", () => {
  it("renders nothing in the normal state", () => {
    expect(render()).toBe("");
  });

  it("keeps the quota-only notice unchanged", () => {
    const html = render({ usage: paidUsage({ status: "expired", used: 0 }) });
    expect(html).toContain("اشتراک تمام شد");
    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("تلاش دوباره");
  });

  it("keeps the error-only block with its retry action", () => {
    const html = render({
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry: vi.fn(),
    });
    expect(html).toContain(TURN_ERROR);
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain('role="status"');
  });

  it("shows both the error and the retry button when the quota is exhausted", () => {
    const html = render({
      usage: freeUsage({ used: 10, limit: 10 }),
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry: vi.fn(),
    });
    expect(html).toContain("سهمیه رایگان امروز تمام شد");
    expect(html).toContain(TURN_ERROR);
    expect(html).toContain("تلاش دوباره");
    // One live region per piece, not one role on a shared parent.
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
  });

  it("shows both when the subscription expired and a turn failed", () => {
    const html = render({
      usage: paidUsage({ status: "expired", used: 0 }),
      error: TURN_ERROR,
      errorCode: null,
      onRetry: vi.fn(),
    });
    expect(html).toContain("اشتراک تمام شد");
    expect(html).toContain(TURN_ERROR);
    expect(html).toContain("تلاش دوباره");
  });

  it("omits the retry button when no retry callback is available", () => {
    const html = render({ error: TURN_ERROR, errorCode: "LLM_UNAVAILABLE" });
    expect(html).toContain(TURN_ERROR);
    expect(html).not.toContain("تلاش دوباره");
  });
});
