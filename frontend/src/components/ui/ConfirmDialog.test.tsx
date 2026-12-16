import { describe, expect, it } from "vitest";
import { nextFocusableIndex } from "./ConfirmDialog";

// The dialog itself needs a DOM (focus trap, scroll-lock, focus return),
// which the node test environment does not provide (#36 pattern: cover the
// pure logic that the DOM wiring delegates to, in plain Vitest). The
// cycling rule below is exactly what the Tab handler applies.
describe("nextFocusableIndex (ConfirmDialog focus trap)", () => {
  it("moves forward and backward by one in the middle", () => {
    expect(nextFocusableIndex(3, 0, false)).toBe(1);
    expect(nextFocusableIndex(3, 1, false)).toBe(2);
    expect(nextFocusableIndex(3, 2, true)).toBe(1);
    expect(nextFocusableIndex(3, 1, true)).toBe(0);
  });

  it("wraps forward past the last element to the first", () => {
    expect(nextFocusableIndex(3, 2, false)).toBe(0);
    expect(nextFocusableIndex(2, 1, false)).toBe(0);
  });

  it("wraps backward past the first element to the last", () => {
    expect(nextFocusableIndex(3, 0, true)).toBe(2);
    expect(nextFocusableIndex(2, 0, true)).toBe(1);
  });

  it("keeps a single focusable element selected in both directions", () => {
    expect(nextFocusableIndex(1, 0, false)).toBe(0);
    expect(nextFocusableIndex(1, 0, true)).toBe(0);
  });

  it("returns -1 when there is nothing focusable", () => {
    expect(nextFocusableIndex(0, -1, false)).toBe(-1);
    expect(nextFocusableIndex(0, 0, true)).toBe(-1);
    expect(nextFocusableIndex(-1, -1, false)).toBe(-1);
  });

  it("enters at the first (forward) or last (backward) when focus is outside", () => {
    expect(nextFocusableIndex(3, -1, false)).toBe(0);
    expect(nextFocusableIndex(3, -1, true)).toBe(2);
  });
});
