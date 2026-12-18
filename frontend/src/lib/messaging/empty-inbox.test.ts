import { describe, expect, it } from "vitest";
import {
  COMPOSER_AWAITING_THREAD_PLACEHOLDER,
  EMPTY_INBOX_MESSAGE,
  EMPTY_THREAD_PANE_MESSAGE,
  START_THREAD_LABEL,
} from "./empty-inbox";

describe("empty inbox copy (#190)", () => {
  it("names the action that is actually on screen", () => {
    expect(EMPTY_INBOX_MESSAGE).toContain(START_THREAD_LABEL);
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
