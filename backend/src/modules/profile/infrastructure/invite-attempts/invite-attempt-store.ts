/**
 * Failed parent invite-code attempts per parent account (#23).
 *
 * After INVITE_ATTEMPT_LIMIT failures inside one INVITE_ATTEMPT_WINDOW_MS
 * window the account is locked for the rest of the window; the use-case
 * then rejects further invite attempts with TOO_MANY_ATTEMPTS. A successful
 * link resets the counter. Redis implementation is the production default;
 * the in-memory one mirrors the OCR fake-queue pattern for NODE_ENV=test.
 */
export const INVITE_ATTEMPT_STORE = Symbol('INVITE_ATTEMPT_STORE');

export const INVITE_ATTEMPT_LIMIT = 5;
export const INVITE_ATTEMPT_WINDOW_MS = 15 * 60_000;

export interface InviteAttemptStore {
  isLocked(parentId: string): Promise<boolean>;
  recordFailure(parentId: string): Promise<void>;
  reset(parentId: string): Promise<void>;
}
