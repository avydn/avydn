import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  CHAT_INCOMPLETE_RESPONSE_MESSAGE,
  CHAT_STALL_TIMEOUT_MS,
  createStallAbortController,
  isAbortError,
} from "./stream-stall";

const SHORT_MS = 1_000;

describe("chat stream stall watchdog (#38)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults to the named 90s stall window", () => {
    expect(CHAT_STALL_TIMEOUT_MS).toBe(90_000);
    expect(CHAT_INCOMPLETE_RESPONSE_MESSAGE).toBe(
      "پاسخ معلم هوشمند کامل نشد.",
    );
  });

  it("does not abort before the window and aborts (stalled) after it", () => {
    vi.useFakeTimers();
    const turn = createStallAbortController(SHORT_MS);
    turn.arm();

    vi.advanceTimersByTime(SHORT_MS - 1);
    expect(turn.signal.aborted).toBe(false);
    expect(turn.hasStalled()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(turn.signal.aborted).toBe(true);
    expect(turn.hasStalled()).toBe(true);
  });

  it("touch() resets the window so a steady stream never stalls", () => {
    vi.useFakeTimers();
    const turn = createStallAbortController(SHORT_MS);
    turn.arm();

    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(SHORT_MS - 1);
      turn.touch();
      expect(turn.signal.aborted).toBe(false);
    }

    vi.advanceTimersByTime(SHORT_MS);
    expect(turn.hasStalled()).toBe(true);
  });

  it("clear() disarms the watchdog without aborting", () => {
    vi.useFakeTimers();
    const turn = createStallAbortController(SHORT_MS);
    turn.arm();
    turn.clear();

    vi.advanceTimersByTime(SHORT_MS * 10);
    expect(turn.signal.aborted).toBe(false);
    expect(turn.hasStalled()).toBe(false);
  });

  it("abort() is a silent cancel: signal aborted, never flagged stalled", () => {
    vi.useFakeTimers();
    const turn = createStallAbortController(SHORT_MS);
    turn.arm();
    turn.abort();

    vi.advanceTimersByTime(SHORT_MS * 10);
    expect(turn.signal.aborted).toBe(true);
    expect(turn.hasStalled()).toBe(false);
  });

  it("touch()/arm() after abort are no-ops", () => {
    vi.useFakeTimers();
    const turn = createStallAbortController(SHORT_MS);
    turn.abort();
    turn.touch();
    turn.arm();

    vi.advanceTimersByTime(SHORT_MS * 10);
    expect(turn.hasStalled()).toBe(false);
  });
});

describe("isAbortError", () => {
  it("recognizes AbortError DOMExceptions and lookalikes only", () => {
    expect(isAbortError(new DOMException("aborted", "AbortError"))).toBe(
      true,
    );
    expect(isAbortError({ name: "AbortError" })).toBe(true);
    expect(isAbortError(new TypeError("fetch failed"))).toBe(false);
    expect(isAbortError(new Error("AbortError"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError(undefined)).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
  });
});
