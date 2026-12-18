import type { ThreadSummary } from "./types";

export type OpenThread = () => Promise<{ thread: ThreadSummary }>;

export type StartThreadOutcome =
  | { status: "started"; thread: ThreadSummary }
  | { status: "failed"; error: unknown };

/**
 * Opens the support thread for an empty inbox (#190).
 *
 * Never throws: the workspace renders the failure with `ErrorState` and the
 * retry button calls this again, so the same flow covers success, failure and
 * the second attempt.
 */
export async function startSupportThread(openThread: OpenThread): Promise<StartThreadOutcome> {
  try {
    const { thread } = await openThread();
    return { status: "started", thread };
  } catch (error) {
    return { status: "failed", error };
  }
}
