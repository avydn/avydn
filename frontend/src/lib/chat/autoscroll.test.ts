import { describe, expect, it } from "vitest";
import {
  NEAR_BOTTOM_THRESHOLD_PX,
  isNearBottom,
  resolveScrollBehavior,
} from "./autoscroll";

const atBottom = { scrollHeight: 1000, scrollTop: 400, clientHeight: 600 };

describe("chat autoscroll (#192)", () => {
  it("uses an 80px near-bottom threshold", () => {
    expect(NEAR_BOTTOM_THRESHOLD_PX).toBe(80);
  });

  it("is near the bottom when pinned to the end", () => {
    expect(isNearBottom(atBottom)).toBe(true);
  });

  it("stays near the bottom just inside the threshold and leaves it at the threshold", () => {
    expect(isNearBottom({ ...atBottom, scrollTop: 400 - 79 })).toBe(true);
    expect(isNearBottom({ ...atBottom, scrollTop: 400 - 80 })).toBe(false);
    expect(isNearBottom({ ...atBottom, scrollTop: 400 - 400 })).toBe(false);
  });

  it("accepts a custom threshold", () => {
    expect(isNearBottom({ ...atBottom, scrollTop: 300 }, 200)).toBe(true);
    expect(isNearBottom({ ...atBottom, scrollTop: 300 }, 50)).toBe(false);
  });

  it("is near the bottom when the content is shorter than the viewport", () => {
    expect(
      isNearBottom({ scrollHeight: 300, scrollTop: 0, clientHeight: 600 }),
    ).toBe(true);
  });

  it("clamps overscroll (rubber-band scrollTop) to the bottom", () => {
    expect(isNearBottom({ ...atBottom, scrollTop: 420 })).toBe(true);
  });

  it("never animates streaming text or reduced-motion readers", () => {
    expect(
      resolveScrollBehavior({ streaming: true, reduceMotion: false }),
    ).toBe("auto");
    expect(resolveScrollBehavior({ streaming: true, reduceMotion: true })).toBe(
      "auto",
    );
    expect(
      resolveScrollBehavior({ streaming: false, reduceMotion: true }),
    ).toBe("auto");
  });

  it("smooths a new or finished message for full-motion readers", () => {
    expect(
      resolveScrollBehavior({ streaming: false, reduceMotion: false }),
    ).toBe("smooth");
  });
});
