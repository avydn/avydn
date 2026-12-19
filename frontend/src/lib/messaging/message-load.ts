// Request bookkeeping for one thread's message loads (#191).
//
// A non-silent load (first open, thread switch, retry) and the silent poll can
// overlap: the slow response of an older request must never overwrite the
// pane, a poll that superseded a non-silent load must still clear its
// skeleton, and a poll superseded by a confirmed send must not be counted as
// a failure. The workspace owns the React state; these rules are pure so they
// can be unit-tested without a DOM.

/** Mutable sequence shared by the load effect, the poll and sends (`useRef`). */
export type LoadSequence = { current: number };

/** What one message load meant for the poll backoff. */
export type LoadOutcome = "ok" | "failed" | "superseded";

/** Starts one request; returns the id later responses compare against. */
export function beginLoad(sequence: LoadSequence): number {
  sequence.current += 1;
  return sequence.current;
}

/** Invalidates every in-flight request (thread switch, confirmed send). */
export function invalidateLoads(sequence: LoadSequence): void {
  sequence.current += 1;
}

/** True while this response is the newest; older ones are ignored. */
export function isCurrentLoad(sequence: LoadSequence, requestId: number): boolean {
  return requestId === sequence.current;
}

/**
 * Failure counter after one poll (#191):
 * - a superseded attempt says nothing about the server, so it neither fails
 *   nor resets the backoff,
 * - a failed message load widens the gap (4s -> 8s -> ... capped at 30s),
 * - a loaded thread resets it, unless the thread-list refresh failed: that
 *   alone must not slow the message poll down, but it also is not a success.
 */
export function nextPollFailures(
  current: number,
  outcome: LoadOutcome,
  threadsOk: boolean,
): number {
  if (outcome === "superseded") return current;
  if (outcome === "failed") return current + 1;
  return threadsOk ? 0 : current;
}
