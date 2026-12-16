import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ErrorState } from "./ErrorState";

describe("ErrorState (#42)", () => {
  it("shows the message as an alert without a retry when onRetry is omitted", () => {
    const html = renderToStaticMarkup(<ErrorState message="بارگذاری ناموفق بود." />);

    expect(html).toContain('role="alert"');
    expect(html).toContain("بارگذاری ناموفق بود.");
    expect(html).not.toContain("<button");
  });

  it("renders a retry button with the default label when onRetry is provided", () => {
    const html = renderToStaticMarkup(
      <ErrorState message="بارگذاری ناموفق بود." onRetry={vi.fn()} />,
    );

    expect(html).toMatch(/<button[^>]*type="button"[^>]*>تلاش دوباره<\/button>/);
  });

  it("uses a custom retry label", () => {
    const html = renderToStaticMarkup(
      <ErrorState message="ارسال ناموفق بود." retryLabel="ارسال دوباره" onRetry={vi.fn()} />,
    );

    expect(html).toContain("ارسال دوباره");
  });
});
