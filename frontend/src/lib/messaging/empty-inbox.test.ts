import { describe, expect, it } from "vitest";
import {
  COMPOSER_AWAITING_THREAD_PLACEHOLDER,
  EMPTY_INBOX_MESSAGE,
  EMPTY_THREAD_PANE_MESSAGE,
  START_THREAD_LABEL,
} from "./empty-inbox";

describe("empty inbox copy (#190)", () => {
  it("renders the exact support-start copy", () => {
    // Concrete literals: the message interpolates the label, so asserting
    // one against the other would pass even if both changed together.
    expect(START_THREAD_LABEL).toBe("شروع گفتگو با پشتیبانی");
    expect(EMPTY_INBOX_MESSAGE).toBe("هنوز گفتگویی ندارید. با دکمهٔ «شروع گفتگو با پشتیبانی» اولین گفتگو را بسازید.");
  });

  it("points the disabled composer at the start action", () => {
    expect(COMPOSER_AWAITING_THREAD_PLACEHOLDER).toContain("گفتگو");
    expect(COMPOSER_AWAITING_THREAD_PLACEHOLDER).toContain("پشتیبانی");
  });

  it("does not promise sending before a thread exists", () => {
    expect(EMPTY_THREAD_PANE_MESSAGE).not.toContain("بفرستید");
    expect(EMPTY_THREAD_PANE_MESSAGE).toContain("شروع");
  });
});
