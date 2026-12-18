export type RetryKind = "load" | "start";

/**
 * Action the ErrorState retry re-runs (#190).
 *
 * A failed start is only worth retrying while the inbox is still empty; once
 * a thread exists (another tab, a poll, a partially created thread) the
 * failure to recover from is loading it, not starting yet another one.
 */
export function retryAction(kind: RetryKind, hasThread: boolean): RetryKind {
  return kind === "start" && !hasThread ? "start" : "load";
}
