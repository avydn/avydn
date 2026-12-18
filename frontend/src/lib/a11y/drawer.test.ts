import { describe, expect, it } from "vitest";
import {
  drawerA11yProps,
  drawerBackgroundInert,
  drawerVisibilityClass,
} from "./drawer";

describe("drawerVisibilityClass (#125)", () => {
  it("hides a closed drawer below lg only", () => {
    expect(drawerVisibilityClass(false)).toBe("max-lg:invisible");
  });

  it("restores visibility while the drawer is open", () => {
    expect(drawerVisibilityClass(true)).toBe("max-lg:visible");
  });
});

describe("drawerA11yProps (#185)", () => {
  const labels = { dialog: "منوی ناوبری", region: "ناوبری داشبورد" };

  it("leaves the desktop sidebar a plain, fully interactive region", () => {
    expect(drawerA11yProps(false, false, labels)).toEqual({
      "aria-label": labels.region,
    });
    expect(drawerA11yProps(false, true, labels)).toEqual({
      "aria-label": labels.region,
    });
  });

  it("removes the closed mobile drawer from focus and the a11y tree", () => {
    const props = drawerA11yProps(true, false, labels);
    expect(props.inert).toBe(true);
    expect(props["aria-hidden"]).toBe(true);
    expect(props.role).toBeUndefined();
    expect(props["aria-modal"]).toBeUndefined();
  });

  it("exposes the open mobile drawer as a labelled modal dialog", () => {
    const props = drawerA11yProps(true, true, labels);
    expect(props.role).toBe("dialog");
    expect(props["aria-modal"]).toBe(true);
    expect(props["aria-label"]).toBe(labels.dialog);
    expect(props.inert).toBeUndefined();
    expect(props["aria-hidden"]).toBeUndefined();
  });
});

describe("drawerBackgroundInert (#185)", () => {
  it("inerts the page behind an open mobile drawer", () => {
    expect(drawerBackgroundInert(true, true)).toBe(true);
  });

  it("leaves the page interactive when the drawer is closed or desktop", () => {
    expect(drawerBackgroundInert(true, false)).toBe(false);
    expect(drawerBackgroundInert(false, true)).toBe(false);
    expect(drawerBackgroundInert(false, false)).toBe(false);
  });
});
