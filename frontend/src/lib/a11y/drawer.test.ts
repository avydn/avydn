import { describe, expect, it } from "vitest";
import { drawerVisibilityClass } from "./drawer";

describe("drawerVisibilityClass (#125)", () => {
  it("hides a closed drawer below lg only", () => {
    expect(drawerVisibilityClass(false)).toBe("max-lg:invisible");
  });

  it("restores visibility while the drawer is open", () => {
    expect(drawerVisibilityClass(true)).toBe("max-lg:visible");
  });
});
