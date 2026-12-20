import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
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

/** Depth-first search of an unrendered element tree for a button element. */
function findButton(node: ReactNode): ReactElement<{ onClick?: () => void }> | null {
  if (!isValidElement<{ children?: ReactNode }>(node)) return null;
  if (node.type === "button") return node as ReactElement<{ onClick?: () => void }>;
  for (const child of Children.toArray(node.props.children)) {
    const found = findButton(child);
    if (found) return found;
  }
  return null;
}

describe("ChatQuotaBanner (#127, #193)", () => {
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

  it("keeps the renewal link after the error on the expired notice (#193)", () => {
    const html = render({
      usage: paidUsage({ status: "expired", used: 0 }),
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry: vi.fn(),
    });
    expect(html).toContain("تمدید اشتراک");
    // Pins the reorder: the error (and its retry) comes before the quota CTA.
    expect(html.indexOf(TURN_ERROR)).toBeLessThan(html.indexOf("تمدید اشتراک"));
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
    expect(html.indexOf(TURN_ERROR)).toBeLessThan(html.indexOf("سهمیه رایگان امروز تمام شد"));
  });

  it("shows both when the subscription expired and a turn failed, error first (#193)", () => {
    const html = render({
      usage: paidUsage({ status: "expired", used: 0 }),
      error: TURN_ERROR,
      errorCode: null,
      onRetry: vi.fn(),
    });
    expect(html).toContain("اشتراک تمام شد");
    expect(html).toContain(TURN_ERROR);
    expect(html).toContain("تلاش دوباره");
    expect(html.indexOf(TURN_ERROR)).toBeLessThan(html.indexOf("اشتراک تمام شد"));
  });

  it("shows both when the subscription is expiring soon and a turn failed, error first (#193)", () => {
    const html = render({
      usage: paidUsage({ expiringSoon: true }),
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry: vi.fn(),
    });
    expect(html).toContain("اشتراک به‌زودی تمام می‌شود");
    expect(html).toContain(TURN_ERROR);
    expect(html).toContain("تلاش دوباره");
    expect(html.indexOf(TURN_ERROR)).toBeLessThan(html.indexOf("اشتراک به‌زودی تمام می‌شود"));
  });

  it("lets the daily-limit notice replace the DAILY_LIMIT error (#193)", () => {
    const html = render({
      usage: freeUsage({ used: 10, limit: 10 }),
      error: "سهمیه امروز تمام شد.",
      errorCode: "DAILY_LIMIT",
      onRetry: vi.fn(),
    });
    expect(html).toContain("سهمیه رایگان امروز تمام شد");
    expect(html).toContain("ارتقا اشتراک");
    expect(html).not.toContain("سهمیه امروز تمام شد.");
    expect(html).not.toContain("تلاش دوباره");
  });

  // Smoke test: passes before #193 as well; it guards against a
  // false-positive quota notice, the DAILY_LIMIT suppression is pinned above.
  it("never shows a quota notice for a non-quota error (#193)", () => {
    const html = render({
      usage: freeUsage(),
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry: vi.fn(),
    });
    expect(html).toContain(TURN_ERROR);
    expect(html).not.toContain('role="status"');
  });

  it("offers the renewal link on the paid daily-limit notice (#193)", () => {
    const html = render({ usage: paidUsage({ used: 50, limit: 50 }) });
    expect(html).toContain("سهمیه امروز تمام شد");
    expect(html).toContain("تمدید اشتراک");
    expect(html).toContain('href="/billing?from=chat"');
    expect(html).toContain('role="status"');
  });

  it("omits the retry button when no retry callback is available", () => {
    const html = render({ error: TURN_ERROR, errorCode: "LLM_UNAVAILABLE" });
    expect(html).toContain(TURN_ERROR);
    expect(html).not.toContain("تلاش دوباره");
  });

  it("calls onRetry from the error banner's retry button (#193)", () => {
    const onRetry = vi.fn();
    const tree = ChatQuotaBanner({
      usage: paidUsage({ status: "expired", used: 0 }),
      error: TURN_ERROR,
      errorCode: "LLM_UNAVAILABLE",
      onRetry,
    });
    const errorNotice = Children.toArray(tree.props.children)
      .filter(isValidElement<{ onRetry?: () => void }>)
      .find((child) => child.props.onRetry === onRetry) as
      | ReactElement<{ message: string; onRetry: () => void }>
      | undefined;
    expect(errorNotice).toBeDefined();
    const { props } = errorNotice!;
    const notice = (errorNotice!.type as (p: typeof props) => ReactElement)(props);
    const button = findButton(notice);
    expect(button).not.toBeNull();
    button!.props.onClick!();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
