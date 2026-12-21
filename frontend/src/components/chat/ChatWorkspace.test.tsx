import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

describe("ChatWorkspace sidebar list requests (#233)", () => {
  const source = readFileSync(
    fileURLToPath(new URL("./ChatWorkspace.tsx", import.meta.url)),
    "utf8",
  );

  it("sends the active-only filter in all three sidebar list calls", () => {
    // The node test environment has no DOM renderer, so the call sites are
    // checked statically: loadFirstPage, refreshMeta and handleLoadMore must
    // all go through sidebarListQuery (archived: false).
    const calls = source.match(/listConversationsPage\(/g) ?? [];
    const filtered =
      source.match(/listConversationsPage\(\s*sidebarListQuery\(/g) ?? [];
    expect(calls).toHaveLength(3);
    expect(filtered).toHaveLength(calls.length);
  });
});
