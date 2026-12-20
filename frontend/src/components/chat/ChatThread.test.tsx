import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChatThreadHeader } from "./ChatThread";

function renderHeader(
  overrides: Partial<Parameters<typeof ChatThreadHeader>[0]> = {},
) {
  return renderToStaticMarkup(
    <ChatThreadHeader
      title="گفتگوی ریاضی"
      subjectLabel="ریاضی"
      onExport={vi.fn()}
      {...overrides}
    />,
  );
}

describe("ChatThreadHeader export control (#212)", () => {
  it("renders the export button at every breakpoint, not in a mobile-only bar", () => {
    const html = renderHeader();
    expect(html).toContain("دریافت متن");
    expect(html).toContain('aria-label="دریافت متن گفتگو"');
    expect(html).toContain("lucide-download");
    expect(html).not.toContain("lg:hidden");
  });

  it("keeps the exporting state disabled and labelled", () => {
    const html = renderHeader({ exporting: true });
    expect(html).toContain("در حال دریافت…");
    expect(html).toContain('aria-label="در حال دریافت متن گفتگو"');
    expect(html).toContain("disabled");
  });

  it("shows the export error with retry and a history link", () => {
    const html = renderHeader({
      exportError: "خروجی گفتگو ناموفق بود. دوباره تلاش کنید.",
      onRetryExport: vi.fn(),
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain("خروجی گفتگو ناموفق بود. دوباره تلاش کنید.");
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain("رفتن به تاریخچه");
    expect(html).toContain('href="/chat/history"');
  });

  it("omits the export control when no handler is provided", () => {
    const html = renderHeader({ onExport: undefined });
    expect(html).not.toContain("دریافت متن");
  });
});
