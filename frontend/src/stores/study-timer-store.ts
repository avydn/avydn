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

type TimerState = {
  firstStartedAt: string | null;
  startedAt: string | null;
  accumulatedMs: number;
  running: boolean;
  subject: string;
  start: (subject: string) => void;
  pause: () => void;
  resume: () => void;
  clear: () => void;
  /** Returns null when less than a full minute was actually measured. */
  stop: (now?: Date) => TimerResult | null;
};

const empty = {
  firstStartedAt: null,
  startedAt: null,
  accumulatedMs: 0,
  running: false,
  subject: "",
};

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
        set({ startedAt: new Date().toISOString(), running: true });
      },
      clear: () => set({ ...empty }),
      stop: (now = new Date()) => {
        const state = get();
        if (!state.firstStartedAt) return null;
        const liveMs =
          state.running && state.startedAt
            ? now.getTime() - Date.parse(state.startedAt)
            : 0;
        const totalMs = state.accumulatedMs + liveMs;
        set({ ...empty });
        if (totalMs < 60_000) return null;
        return {
          subject: state.subject,
          startedAt: state.firstStartedAt,
          endedAt: now.toISOString(),
          durationMinutes: Math.floor(totalMs / 60_000),
        };
      },
    }),
    { name: "novis-study-timer" },
  ),
);

export function timerElapsedMs(
  state: Pick<TimerState, "running" | "startedAt" | "accumulatedMs">,
  now = Date.now(),
): number {
  return (
    state.accumulatedMs +
    (state.running && state.startedAt ? now - Date.parse(state.startedAt) : 0)
  );
}
