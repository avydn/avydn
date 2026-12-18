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
