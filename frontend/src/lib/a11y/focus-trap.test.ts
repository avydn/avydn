import { describe, expect, it } from "vitest";
import { createTrapStack, nextFocusableIndex } from "./focus-trap";

// The hook itself needs a DOM (focus move, scroll-lock, focus return), which
// the node test environment does not provide (#36 pattern: cover the pure
// logic the DOM wiring delegates to, in plain Vitest).
describe("nextFocusableIndex (focus trap)", () => {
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

describe("createTrapStack (nested surfaces)", () => {
  it("only treats the most recently pushed trap as top", () => {
    const stack = createTrapStack<string>();
    stack.push("drawer");
    expect(stack.isTop("drawer")).toBe(true);
    stack.push("menu");
    expect(stack.isTop("menu")).toBe(true);
    expect(stack.isTop("drawer")).toBe(false);
  });

  it("hands control back to the parent trap when the child is removed", () => {
    const stack = createTrapStack<string>();
    stack.push("drawer");
    stack.push("menu");
    stack.remove("menu");
    expect(stack.isTop("drawer")).toBe(true);
    expect(stack.size()).toBe(1);
  });

  it("ignores removing an id that was never pushed or was already removed", () => {
    const stack = createTrapStack<string>();
    stack.push("drawer");
    stack.remove("missing");
    stack.remove("drawer");
    stack.remove("drawer");
    expect(stack.size()).toBe(0);
    expect(stack.isTop("drawer")).toBe(false);
  });
});
