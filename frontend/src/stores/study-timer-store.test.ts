import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// zustand's persist middleware touches localStorage when the store module is
// imported; provide an in-memory stand-in before that import runs.
vi.hoisted(() => {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
});

import {
  decideStop,
  timerElapsedMs,
  useStudyTimerStore,
} from "./study-timer-store";

const T0 = new Date("2026-12-18T08:00:00.000Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  useStudyTimerStore.getState().clear();
});

afterEach(() => {
  useStudyTimerStore.getState().clear();
  vi.useRealTimers();
});

describe("study timer stop / clear / discard", () => {
  it("keeps the measured time after stop so a cancelled form can still save it", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(5 * 60_000);

    const result = useStudyTimerStore.getState().stop();

    expect(result).toMatchObject({
      subject: "math",
      startedAt: T0.toISOString(),
      durationMinutes: 5,
    });
    const state = useStudyTimerStore.getState();
    expect(state.firstStartedAt).toBe(T0.toISOString());
    expect(state.running).toBe(false);
    expect(state.startedAt).toBeNull();
    expect(timerElapsedMs(state, Date.now())).toBe(5 * 60_000);
  });

  it("shows the kept duration again when the form is reopened", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(5 * 60_000);
    const first = useStudyTimerStore.getState().stop();
    vi.advanceTimersByTime(30 * 60_000);

    const reopened = useStudyTimerStore.getState().stop();

    expect(first?.durationMinutes).toBe(5);
    expect(reopened?.durationMinutes).toBe(5);
    expect(reopened?.startedAt).toBe(first?.startedAt);
    // Frozen once: idle time between stop and reopen is not study time.
    expect(reopened?.endedAt).toBe(first?.endedAt);
    expect(reopened?.endedAt).toBe(
      new Date(T0.getTime() + 5 * 60_000).toISOString(),
    );
  });

  it("clears the timer after a successful save", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(5 * 60_000);
    useStudyTimerStore.getState().stop();

    useStudyTimerStore.getState().clear();

    const state = useStudyTimerStore.getState();
    expect(state.firstStartedAt).toBeNull();
    expect(state.accumulatedMs).toBe(0);
    expect(timerElapsedMs(state, Date.now())).toBe(0);
  });

  it("clears the timer only through an explicit discard", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(5 * 60_000);
    useStudyTimerStore.getState().stop();

    useStudyTimerStore.getState().discard();

    const state = useStudyTimerStore.getState();
    expect(state.firstStartedAt).toBeNull();
    expect(state.running).toBe(false);
    expect(timerElapsedMs(state, Date.now())).toBe(0);
  });

  it("keeps a running timer when under a minute was measured", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(45_000);

    expect(useStudyTimerStore.getState().stop()).toBeNull();

    const state = useStudyTimerStore.getState();
    expect(state.running).toBe(true);
    expect(state.firstStartedAt).toBe(T0.toISOString());
    expect(state.endedAt).toBeNull();
    expect(timerElapsedMs(state, Date.now())).toBe(45_000);
  });

  it("resumes from the kept elapsed time instead of restarting", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(2 * 60_000);
    useStudyTimerStore.getState().stop();
    vi.advanceTimersByTime(60_000);

    const frozen = useStudyTimerStore.getState().endedAt;
    useStudyTimerStore.getState().resume();
    vi.advanceTimersByTime(3 * 60_000);
    const result = useStudyTimerStore.getState().stop();

    expect(result?.durationMinutes).toBe(5);
    expect(result?.endedAt).not.toBe(frozen);
  });

  it("never rewinds the displayed elapsed time right after resume (#259)", () => {
    useStudyTimerStore.getState().start("math");
    vi.advanceTimersByTime(10 * 60_000);
    useStudyTimerStore.getState().pause();

    // The UI's `now` still holds the last tick from before the pause.
    const staleNow = Date.now();
    const atPause = timerElapsedMs(useStudyTimerStore.getState(), staleNow);
    expect(atPause).toBe(10 * 60_000);

    vi.advanceTimersByTime(60_000);
    useStudyTimerStore.getState().resume();

    // Resume stamps a fresh `startedAt`; the stale clock must not subtract
    // the paused minute (10:00, not 9:00 or a negative value).
    const afterResume = timerElapsedMs(useStudyTimerStore.getState(), staleNow);
    expect(afterResume).toBeGreaterThanOrEqual(atPause);
    expect(afterResume).toBe(10 * 60_000);
  });
});

describe("decideStop", () => {
  it("reports idle when no session was started", () => {
    expect(
      decideStop(
        {
          firstStartedAt: null,
          startedAt: null,
          accumulatedMs: 0,
          endedAt: null,
          running: false,
          subject: "",
        },
        T0,
      ),
    ).toEqual({ kind: "idle" });
  });

  it("does not freeze the timer under a full minute", () => {
    const outcome = decideStop(
      {
        firstStartedAt: T0.toISOString(),
        startedAt: T0.toISOString(),
        accumulatedMs: 0,
        endedAt: null,
        running: true,
        subject: "math",
      },
      new Date(T0.getTime() + 30_000),
    );

    expect(outcome).toEqual({ kind: "too-short", elapsedMs: 30_000 });
  });
});

describe("timerElapsedMs", () => {
  it("clamps a rewound clock instead of showing a negative elapsed", () => {
    const startedAt = new Date(10_000).toISOString();

    expect(
      timerElapsedMs({ running: true, startedAt, accumulatedMs: 600_000 }, 0),
    ).toBe(600_000);
  });
});
