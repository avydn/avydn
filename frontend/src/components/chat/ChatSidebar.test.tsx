import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChatSidebar } from "./ChatSidebar";

const baseProps = {
  items: [],
  activeId: null,
  usage: null,
  onClose: vi.fn(),
  onSelect: vi.fn(),
  onNew: vi.fn(),
  onDelete: vi.fn(),
};

describe("ChatSidebar mobile drawer (#125)", () => {
  it("keeps the closed drawer out of the tab order below lg", () => {
    const html = renderToStaticMarkup(<ChatSidebar {...baseProps} open={false} />);
    expect(html).toContain("max-lg:invisible");
    expect(html).not.toContain("max-lg:visible");
    // Desktop is a static sidebar: the closed drawer stays visible there.
    expect(html).toContain("lg:translate-x-0");
  });

  it("restores visibility while the drawer is open", () => {
    const html = renderToStaticMarkup(<ChatSidebar {...baseProps} open />);
    expect(html).toContain("max-lg:visible");
    expect(html).not.toContain("max-lg:invisible");
  });
});

describe("ChatSidebar search error (#183)", () => {
  it("shows the failed search with a manual retry", () => {
    const html = renderToStaticMarkup(
      <ChatSidebar
        {...baseProps}
        open
        onSearch={vi.fn()}
        searchError="بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید."
        onRetrySearch={vi.fn()}
      />,
    );
    expect(html).toContain("بارگذاری تاریخچه ناموفق بود");
    expect(html).toContain("تلاش دوباره");
  });

  it("leaves no retry behind once the search recovers", () => {
    const html = renderToStaticMarkup(
      <ChatSidebar {...baseProps} open onSearch={vi.fn()} />,
    );
    expect(html).not.toContain("تلاش دوباره");
  });
});

describe("ChatSidebar load more (#183)", () => {
  it("disables the more button while a page is in flight", () => {
    const html = renderToStaticMarkup(
      <ChatSidebar
        {...baseProps}
        open
        onLoadMore={vi.fn()}
        hasMore
        loadingMore
      />,
    );
    expect(html).toContain("در حال بارگذاری…");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>در حال بارگذاری…/);
  });

  it("keeps the more button enabled when idle", () => {
    const html = renderToStaticMarkup(
      <ChatSidebar {...baseProps} open onLoadMore={vi.fn()} hasMore />,
    );
    expect(html).toContain("بیشتر");
    expect(html).not.toContain("در حال بارگذاری…");
  });
});
