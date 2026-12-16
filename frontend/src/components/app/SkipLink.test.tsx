import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MAIN_CONTENT_ID, SkipLink } from "./SkipLink";

// react-dom/server renders the real markup in the node test environment, so
// the skip-link contract from #41 is asserted on the actual DOM output.
describe("SkipLink (#41)", () => {
  it("targets the main-content landmark with a Persian label", () => {
    const html = renderToStaticMarkup(<SkipLink />);

    expect(MAIN_CONTENT_ID).toBe("main-content");
    expect(html).toContain(`href="#${MAIN_CONTENT_ID}"`);
    expect(html).toContain("پرش به محتوای اصلی");
  });

  it("stays visually hidden until it receives focus", () => {
    const html = renderToStaticMarkup(<SkipLink />);

    expect(html).toContain("sr-only");
    expect(html).toContain("focus:not-sr-only");
    expect(html).toContain("focus:absolute");
  });
});
