import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChatHistoryError } from "./ChatHistoryError";

describe("ChatHistoryError (#183)", () => {
  it("announces only the message, not the retry button", () => {
    const html = renderToStaticMarkup(
      <ChatHistoryError
        message="بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید."
        onRetry={vi.fn()}
      />,
    );
    // The alert is the message span itself, never a wrapper around the button.
    expect(html).toMatch(
      /<span role="alert"[^>]*>بارگذاری تاریخچه ناموفق بود\. دوباره تلاش کنید\.<\/span>/,
    );
    expect(html).not.toMatch(/<div[^>]*role="alert"/);
    expect(html).toContain("تلاش دوباره");
  });

  it("renders without a retry when none is available", () => {
    const html = renderToStaticMarkup(
      <ChatHistoryError message="بارگذاری تاریخچه ناموفق بود." />,
    );
    expect(html).toContain("بارگذاری تاریخچه ناموفق بود.");
    expect(html).not.toContain("<button");
  });
});
