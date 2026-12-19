import { describe, expect, it } from "vitest";
import { retryAction } from "./retry";

describe("retryAction (#190)", () => {
  it("retries starting only while the inbox is still empty", () => {
    expect(retryAction("start", false)).toBe("start");
  });

  it("switches a stale start failure to loading once a thread exists", () => {
    expect(retryAction("start", true)).toBe("load");
  });

  it("always retries a load failure as a load", () => {
    expect(retryAction("load", false)).toBe("load");
    expect(retryAction("load", true)).toBe("load");
  });
});
