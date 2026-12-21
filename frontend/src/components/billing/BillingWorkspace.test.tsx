import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { BillingChildrenFallback } from "./BillingWorkspace";

const ERROR = "دریافت لیست فرزندان ناموفق بود. دوباره تلاش کنید.";
const EMPTY = "هنوز فرزندی به حساب شما متصل نیست.";

function render(
  overrides: Partial<Parameters<typeof BillingChildrenFallback>[0]> = {},
) {
  return renderToStaticMarkup(
    <BillingChildrenFallback
      error={null}
      ready
      count={0}
      onRetry={vi.fn()}
      {...overrides}
    />,
  );
}

describe("BillingWorkspace children load (#248)", () => {
  it("shows the children error with a retry instead of the empty state", () => {
    const html = render({ error: ERROR, ready: false });

    expect(html).toContain(ERROR);
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain(EMPTY);
  });

  it("keeps the error even when a stale child is still counted", () => {
    const html = render({ error: ERROR, count: 1 });

    expect(html).toContain(ERROR);
    expect(html).not.toContain(EMPTY);
  });

  it("keeps the empty state for a successful empty response", () => {
    const html = render();

    expect(html).toContain(EMPTY);
    expect(html).not.toContain(ERROR);
    expect(html).not.toContain("تلاش دوباره");
  });

  it("renders nothing while loading or once a child is available", () => {
    expect(render({ ready: false })).toBe("");
    expect(render({ count: 1 })).toBe("");
  });
});
