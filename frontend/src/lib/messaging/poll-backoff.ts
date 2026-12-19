// Recursive poll timer with failure backoff for the messaging workspace (#49).
//
// A fixed setInterval computed its delay once, before any failure had been
// counted, so an offline/erroring poll kept hammering the API every 4s
// forever. This chain schedules a single attempt at a time and re-reads the
// delay after each attempt, so the caller's failure counter can widen the gap
// (capped at 30s) and a success can shrink it back to the base.

export const POLL_BASE_DELAY_MS = 4_000;
export const POLL_MAX_DELAY_MS = 30_000;

/**
 * Delay before the next poll (#191): doubles per consecutive failure
 * (4s -> 8s -> 16s -> ...), capped at 30s, and back to 4s once the counter
 * is reset after a success.
 */
export function pollDelay(failureCount: number): number {
  const failures = Number.isFinite(failureCount) ? Math.max(0, Math.floor(failureCount)) : 0;
  // Clamp the exponent so a huge counter cannot overflow to Infinity first.
  return Math.min(POLL_MAX_DELAY_MS, POLL_BASE_DELAY_MS * 2 ** Math.min(failures, 8));
}

export type PollTimerOptions = {
  /** One poll attempt. A rejection is swallowed so the chain keeps running. */
  poll: () => void | Promise<void>;
  /** Delay before the next attempt, read after every attempt. */
  nextDelay: () => number;
  /** While false no poll runs, but the chain keeps ticking at the base delay. */
  isVisible?: () => boolean;
};

/**
 * Starts a recursive setTimeout chain and returns a stop function that
 * cancels the pending timer (in-flight attempts finish without rescheduling).
 */
export function startPollTimer({
  poll,
  nextDelay,
  isVisible = () => true,
}: PollTimerOptions): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function schedule(delay: number) {
    if (stopped) return;
    timer = setTimeout(() => void tick(), delay);
  }

  async function tick() {
    timer = null;
    if (stopped) return;
    if (!isVisible()) {
      // Match the old interval: keep ticking while hidden so polling
      // resumes within the base delay once the tab is visible again.
      schedule(POLL_BASE_DELAY_MS);
      return;
    }
    try {
      await poll();
    } catch {
      // The caller owns error state and the failure counter; keep ticking.
    }
    if (!stopped) schedule(nextDelay());
  }

  schedule(nextDelay());

  return () => {
    stopped = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
