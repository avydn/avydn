// Outcome of one tutor-chat turn (#132).
//
// The send/stream itself is the only source of success or failure. The
// metadata refresh (history list + daily quota) that follows a successful
// turn is a side effect: when it fails, the tutor reply must stay on screen
// and the turn must never be reported as a failed send.

import { isAbortError } from "./stream-stall";
import { ChatError } from "./types";

export type TurnOutcome =
  | { kind: "success" }
  | { kind: "silent" }
  | { kind: "stall" }
  | { kind: "failure"; chatError: ChatError | null };

export type TurnOutcomeInput = {
  /** Error thrown by the send/stream, or null when it resolved. */
  error: unknown | null;
  /** The turn's signal was aborted (silent cancel or stall watchdog). */
  aborted: boolean;
  /** The turn is still the active one (not superseded by a newer turn). */
  current: boolean;
  /** The stall watchdog itself fired (distinct from a silent abort). */
  stalled: boolean;
};

/**
 * Classifies how a settled turn should affect the UI: keep the successful
 * result, stay silent (aborted/superseded), surface the retryable stall
 * message, or surface a real send failure. A failing metadata refresh is
 * not part of this decision at all (#132) — it runs through
 * `runMetaRefresh` after the turn already succeeded.
 */
export function resolveTurnOutcome({
  error,
  aborted,
  current,
  stalled,
}: TurnOutcomeInput): TurnOutcome {
  if (error === null) {
    return aborted || !current ? { kind: "silent" } : { kind: "success" };
  }
  // The watchdog aborts the signal too; a stall is the meaningful outcome
  // (retryable) as long as this turn is still the visible one.
  if (stalled) return current ? { kind: "stall" } : { kind: "silent" };
  if (aborted || isAbortError(error) || !current) return { kind: "silent" };
  return {
    kind: "failure",
    chatError: error instanceof ChatError ? error : null,
  };
}

/**
 * Runs the post-turn metadata refresh without letting its failure affect
 * the turn that already succeeded (#132). Resolves true when the refresh
 * succeeded and false when it failed; it never rejects, so callers can
 * fire-and-forget it.
 */
export async function runMetaRefresh(
  refresh: () => Promise<void>,
): Promise<boolean> {
  try {
    await refresh();
    return true;
  } catch {
    return false;
  }
}
