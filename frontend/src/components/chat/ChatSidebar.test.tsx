import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
const viewport = vi.hoisted(() => ({ mobile: false }));
const trapOptions = vi.hoisted(() => [] as Array<{ active?: boolean }>);

vi.mock("@/lib/hooks/use-media-query", () => ({
  useIsMobile: () => viewport.mobile,
}));

vi.mock("@/lib/a11y/focus-trap", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/a11y/focus-trap")>();
  return {
    ...actual,
    useFocusTrap: (_ref: unknown, options: { active?: boolean } = {}) => {
      trapOptions.push({ active: options.active });
    },
  };
});

import { ChatSidebar } from "./ChatSidebar";
import type { ConversationSummary } from "@/lib/chat/types";

const baseProps = {
  items: [],
  activeId: null,
  usage: null,
  onClose: vi.fn(),
  onSelect: vi.fn(),
  onNew: vi.fn(),
  onDelete: vi.fn(),
};

const conversation: ConversationSummary = {
  id: "conv-1",
  subject: "math",
  title: "معادله درجه دو",
  preview: "چطور حل کنم؟",
  updatedAt: "2026-01-01T00:00:00.000Z",
  messageCount: 2,
  archivedAt: null,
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

describe("ChatSidebar responsive drawer a11y (#185)", () => {
  function renderAt(mobile: boolean, open: boolean) {
    viewport.mobile = mobile;
    try {
      return renderToStaticMarkup(<ChatSidebar {...baseProps} open={open} />);
    } finally {
      viewport.mobile = false;
    }
  }

  function asideTag(html: string) {
    return html.match(/<aside[^>]*>/)?.[0] ?? "";
  }

  it("inerts the closed drawer on mobile", () => {
    const aside = asideTag(renderAt(true, false));
    expect(aside).not.toBe("");
    expect(aside).toContain("inert");
    expect(aside).toContain('aria-hidden="true"');
  });

  it("exposes the open drawer as a modal dialog on mobile", () => {
    const aside = asideTag(renderAt(true, true));
    expect(aside).toContain('role="dialog"');
    expect(aside).toContain('aria-modal="true"');
    expect(aside).not.toContain("inert");
    expect(aside).not.toContain("aria-hidden");
  });

  it("never inerts the static desktop sidebar", () => {
    const aside = asideTag(renderAt(false, false));
    expect(aside).not.toBe("");
    expect(aside).not.toContain("inert");
    expect(aside).not.toContain("aria-hidden");
    expect(aside).not.toContain('role="dialog"');
  });
});

describe("ChatSidebar conversation row (#209)", () => {
  it("keeps the row a div and its controls separate labeled buttons", () => {
    const html = renderToStaticMarkup(
      <ChatSidebar
        {...baseProps}
        items={[conversation]}
        open
        onRename={vi.fn()}
        onArchive={vi.fn()}
      />,
    );

    expect(html).toContain("معادله درجه دو");
    expect(html).toContain('aria-label="گزینه‌ها معادله درجه دو"');
    expect(html).toContain('aria-label="حذف معادله درجه دو"');
    // The row wrapper is a div, and no interactive control nests another.
    expect(html).toMatch(/<li[^>]*><div[^>]*class="group /);
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/);
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<input/);
  });
});

describe("ChatSidebar focus trap gating (#185)", () => {
  function trapActiveFor(mobile: boolean, open: boolean) {
    viewport.mobile = mobile;
    trapOptions.length = 0;
    try {
      renderToStaticMarkup(<ChatSidebar {...baseProps} open={open} />);
      return trapOptions.map((options) => options.active);
    } finally {
      viewport.mobile = false;
    }
  }

  it("traps only an open mobile drawer", () => {
    expect(trapActiveFor(true, true)).toEqual([true]);
    expect(trapActiveFor(true, false)).toEqual([false]);
  });

  it("never traps the static desktop sidebar, even while open", () => {
    expect(trapActiveFor(false, true)).toEqual([false]);
    expect(trapActiveFor(false, false)).toEqual([false]);
  });
});
