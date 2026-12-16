// Per-turn abort + stall watchdog for the tutor chat stream (#38).
//
// One controller per chat turn: the workspace aborts it silently when the
// user switches conversation, leaves the page, or starts a new turn, and
// the watchdog aborts it (flagged via `hasStalled()`) when the stream
// produces no chunk for the stall window — the distinction lets the
// caller swallow silent aborts but surface stall aborts as a retryable
// "response never completed" error instead of an endless typing state.

/**
 * No-chunk window before a stream is declared stalled. Matches the
 * existing 90s chat timeout scale on the frontend (CHAT_TIMEOUT_MS in
 * lib/api/chat.ts); legitimate streams reset it on every chunk/event.
 */
export const CHAT_STALL_TIMEOUT_MS = 90_000;

/** Shown when the stream stalls/ends without a `done` event (#38). */
export const CHAT_INCOMPLETE_RESPONSE_MESSAGE = "پاسخ معلم هوشمند کامل نشد.";

export type StallAbortController = {
  controller: AbortController;
  signal: AbortSignal;
  /** (Re)starts the stall window. No-op once aborted or stalled. */
  arm: () => void;
  /** Same as `arm()` — call on every stream chunk/event. */
  touch: () => void;
  /** Stops the watchdog without aborting (turn settled normally). */
  clear: () => void;
  /** Silent cancel: clears the watchdog, then aborts the signal. */
  abort: () => void;
  /** True only when the watchdog itself fired (not a silent abort). */
  hasStalled: () => boolean;
};

export function createStallAbortController(
  timeoutMs: number = CHAT_STALL_TIMEOUT_MS,
): StallAbortController {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stalled = false;

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function arm() {
    clearTimer();
    if (stalled || controller.signal.aborted) return;
    timer = setTimeout(() => {
      timer = null;
      stalled = true;
      controller.abort();
    }, timeoutMs);
  }

  return {
    controller,
    signal: controller.signal,
    arm,
    touch: arm,
    clear: clearTimer,
    abort: () => {
      clearTimer();
      controller.abort();
    },
    hasStalled: () => stalled,
  };
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}
