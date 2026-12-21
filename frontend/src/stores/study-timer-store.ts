"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type TimerResult = {
  /** ISO timestamp of the first start, used to prefill the session form. */
  startedAt: string;
  subject: string;
  endedAt: string;
  durationMinutes: number;
};

export type TimerSnapshot = {
  firstStartedAt: string | null;
  startedAt: string | null;
  accumulatedMs: number;
  /** Frozen end timestamp: set once by the first stop, dropped on resume. */
  endedAt: string | null;
  running: boolean;
  subject: string;
};

type TimerState = TimerSnapshot & {
  start: (subject: string) => void;
  pause: () => void;
  resume: () => void;
  /** Resets the timer once the measured session was saved. */
  clear: () => void;
  /** Resets the timer when the user explicitly throws the measurement away. */
  discard: () => void;
  /** Freezes the timer and returns the measured result without clearing it. */
  stop: (now?: Date) => TimerResult | null;
};

const empty: TimerSnapshot = {
  firstStartedAt: null,
  startedAt: null,
  accumulatedMs: 0,
  endedAt: null,
  running: false,
  subject: "",
};

export type StopOutcome =
  | { kind: "idle" }
  | { kind: "too-short"; elapsedMs: number }
  | {
      kind: "measured";
      elapsedMs: number;
      result: TimerResult;
      next: TimerSnapshot;
    };

/**
 * Pure stop decision (#128): freezes the timer at `now` and builds the
 * session prefill, or reports why there is nothing to register. The measured
 * time stays in state so a cancelled form can reopen with the same duration;
 * only `clear` (after a successful save) or `discard` (explicit) reset it.
 *
 * `endedAt` is frozen by the first stop and reused afterwards: the form
 * defaults to end-time mode from it, so regenerating it on every reopen would
 * silently count the idle time between stop and save as study time.
 */
export function decideStop(snapshot: TimerSnapshot, now: Date): StopOutcome {
  if (!snapshot.firstStartedAt) return { kind: "idle" };
  const liveMs =
    snapshot.running && snapshot.startedAt
      ? Math.max(0, now.getTime() - Date.parse(snapshot.startedAt))
      : 0;
  const elapsedMs = snapshot.accumulatedMs + liveMs;
  // Under a full minute nothing is registrable yet; deliberately keep the
  // timer as-is (running or paused) so the measured time is not lost.
  if (elapsedMs < 60_000) return { kind: "too-short", elapsedMs };
  const endedAt = snapshot.endedAt ?? now.toISOString();
  return {
    kind: "measured",
    elapsedMs,
    next: {
      ...snapshot,
      accumulatedMs: elapsedMs,
      startedAt: null,
      running: false,
      endedAt,
    },
    result: {
      subject: snapshot.subject,
      startedAt: snapshot.firstStartedAt,
      endedAt,
      durationMinutes: Math.floor(elapsedMs / 60_000),
    },
  };
}

/**
 * Persisted so a reload never loses a running session. Elapsed time is
 * derived from timestamps, never accumulated in a background interval.
 */
export const useStudyTimerStore = create<TimerState>()(
  persist(
    (set, get) => ({
      ...empty,
      start: (subject) =>
        set({
          ...empty,
          subject,
          firstStartedAt: new Date().toISOString(),
          startedAt: new Date().toISOString(),
          running: true,
        }),
      pause: () => {
        const state = get();
        if (!state.running || !state.startedAt) return;
        set({
          accumulatedMs:
            state.accumulatedMs + Date.now() - Date.parse(state.startedAt),
          startedAt: null,
          running: false,
        });
      },
      resume: () => {
        const state = get();
        if (state.running || !state.firstStartedAt) return;
        // A resumed session is no longer frozen: a later stop ends it anew.
        set({ startedAt: new Date().toISOString(), running: true, endedAt: null });
      },
      clear: () => set({ ...empty }),
      discard: () => get().clear(),
      stop: (now = new Date()) => {
        const outcome = decideStop(get(), now);
        if (outcome.kind !== "measured") return null;
        set(outcome.next);
        return outcome.result;
      },
    }),
    { name: "novis-study-timer" },
  ),
);

export function timerElapsedMs(
  state: Pick<TimerState, "running" | "startedAt" | "accumulatedMs">,
  now = Date.now(),
): number {
  // `now` can lag behind `startedAt` right after resume (#259): the caller's
  // clock holds the last tick from before the pause while `resume` stamps a
  // fresh `startedAt`. Clamp the live segment so a stale clock can neither
  // rewind below the accumulated time nor produce a negative display.
  const liveMs =
    state.running && state.startedAt ? now - Date.parse(state.startedAt) : 0;
  return Math.max(0, state.accumulatedMs + Math.max(0, liveMs));
}
