import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MOBILE_QUERY,
  subscribeMediaQuery,
  useIsMobile,
} from "./use-media-query";

function ViewportProbe() {
  return <span>{useIsMobile() ? "mobile" : "desktop"}</span>;
}

describe("useIsMobile server snapshot (#185)", () => {
  it("renders the desktop default when there is no viewport", () => {
    expect(renderToStaticMarkup(<ViewportProbe />)).toBe("<span>desktop</span>");
  });
});

describe("subscribeMediaQuery (#185)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("listens to the queried media list and unsubscribes on cleanup", () => {
    const media = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const matchMedia = vi.fn(() => media);
    vi.stubGlobal("window", { matchMedia });

    const onChange = vi.fn();
    const unsubscribe = subscribeMediaQuery(MOBILE_QUERY, onChange);

    expect(matchMedia).toHaveBeenCalledWith(MOBILE_QUERY);
    expect(media.addEventListener).toHaveBeenCalledWith("change", onChange);
    const handler = media.addEventListener.mock.calls[0]?.[1] as () => void;
    handler();
    expect(onChange).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(media.removeEventListener).toHaveBeenCalledWith("change", onChange);
  });
});
