import { afterEach, describe, expect, it, vi } from "vitest";
import {
  POLL_BASE_DELAY_MS,
  POLL_MAX_DELAY_MS,
  pollDelay,
  startPollTimer,
} from "./poll-backoff";

afterEach(() => {
  vi.useRealTimers();
});

describe("pollDelay (#49/#191)", () => {
  it("starts at the 4s base with no failure", () => {
    expect(pollDelay(0)).toBe(4_000);
  });

  it("doubles after each consecutive failure: 4s -> 8s -> 16s", () => {
    expect(pollDelay(1)).toBe(8_000);
    expect(pollDelay(2)).toBe(16_000);
  });

  it("caps at 30s", () => {
    expect(pollDelay(3)).toBe(POLL_MAX_DELAY_MS);
    expect(pollDelay(8)).toBe(POLL_MAX_DELAY_MS);
    expect(pollDelay(500)).toBe(POLL_MAX_DELAY_MS);
  });

  it("treats invalid counts as no failures", () => {
    expect(pollDelay(-3)).toBe(POLL_BASE_DELAY_MS);
    expect(pollDelay(Number.NaN)).toBe(POLL_BASE_DELAY_MS);
    expect(pollDelay(2.9)).toBe(16_000);
  });
});

describe("startPollTimer (#49/#191)", () => {
  it("re-reads the delay after each attempt so failures back off", async () => {
    vi.useFakeTimers();
    let failures = 0;
    let attempts = 0;
    const stop = startPollTimer({
      poll: () => {
        attempts += 1;
        failures += 1;
      },
      nextDelay: () => pollDelay(failures),
    });

    // First attempt after the base 4s; one failure -> next gap is 8s.
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(1);
    // 4s into the 8s gap: no attempt yet.
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(1);
    // The 8s gap completes: second attempt, two failures -> next gap is 16s.
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(2);
    // 8s into the 16s gap: still waiting.
    await vi.advanceTimersByTimeAsync(8_000);
    expect(attempts).toBe(2);
    // The 16s gap completes: third attempt.
    await vi.advanceTimersByTimeAsync(8_000);
    expect(attempts).toBe(3);

    stop();
  });

  it("drops back to the base delay after a success", async () => {
    vi.useFakeTimers();
    let failures = 2;
    let attempts = 0;
    const stop = startPollTimer({
      poll: () => {
        attempts += 1;
        failures = 0; // success resets the counter
      },
      nextDelay: () => pollDelay(failures),
    });

    await vi.advanceTimersByTimeAsync(pollDelay(2));
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(2);

    stop();
  });

  it("stops scheduling once stopped", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const stop = startPollTimer({
      poll: () => {
        attempts += 1;
      },
      nextDelay: () => POLL_BASE_DELAY_MS,
    });

    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(1);
    stop();
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS * 10);
    expect(attempts).toBe(1);
  });

  it("skips the poll while hidden but keeps the chain alive", async () => {
    vi.useFakeTimers();
    let visible = false;
    let attempts = 0;
    const stop = startPollTimer({
      poll: () => {
        attempts += 1;
      },
      nextDelay: () => POLL_BASE_DELAY_MS,
      isVisible: () => visible,
    });

    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS * 3);
    expect(attempts).toBe(0);
    visible = true;
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(1);

    stop();
  });

  it("keeps ticking when a poll rejects", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const stop = startPollTimer({
      poll: async () => {
        attempts += 1;
        throw new Error("offline");
      },
      nextDelay: () => POLL_BASE_DELAY_MS,
    });

    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(POLL_BASE_DELAY_MS);
    expect(attempts).toBe(2);

    stop();
  });
});
