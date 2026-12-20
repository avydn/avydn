import { ChatError, type ChatErrorCode } from "./types";

/**
 * The chat workspace's single error slot (#193). The message and its code
 * live together, so a stale DAILY_LIMIT code can never outlive its message
 * and hide a later, unrelated failure behind the quota notice.
 */
export type ChatErrorState = { message: string; code: ChatErrorCode | null };

/**
 * Builds the slot from a thrown error. A ChatError keeps its own code;
 * anything else is an uncoded failure described by the caller's Persian
 * fallback -- either way a previous code is always replaced.
 */
export function chatErrorState(err: unknown, fallback: string): ChatErrorState {
  return err instanceof ChatError
    ? { message: err.message, code: err.code }
    : { message: fallback, code: null };
}
