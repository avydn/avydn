import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceHistoryBanner } from "./ChatWorkspace";

const message = "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید.";

describe("ChatWorkspace mobile history banner (#183)", () => {
  it("shows the failed load with a retry while the drawer is closed", () => {
    const html = renderToStaticMarkup(
      <WorkspaceHistoryBanner
        message={message}
        sidebarOpen={false}
        onRetry={vi.fn()}
      />,
    );
    expect(html).toContain(message);
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('role="alert"');
  });

  it("hides the banner while the open drawer shows the same error", () => {
    // Both instances would be live alerts on mobile: exactly one may remain.
    const html = renderToStaticMarkup(
      <WorkspaceHistoryBanner message={message} sidebarOpen onRetry={vi.fn()} />,
    );
    expect(html).toBe("");
  });

  it("renders nothing without an error", () => {
    const html = renderToStaticMarkup(
      <WorkspaceHistoryBanner
        message={null}
        sidebarOpen={false}
        onRetry={vi.fn()}
      />,
    );
    expect(html).toBe("");
  });
});
