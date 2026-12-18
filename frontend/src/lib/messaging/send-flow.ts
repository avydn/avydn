// In-flight guard + draft keeping for sending a direct message (#129).
//
// The composer used to clear the textarea before the request settled, so a
// failed send lost what the user had typed, and a double submit could post
// the same message twice. The guard is a mutable ref (not React state)
// because two submits can fire in the same tick, before a disabled button
// re-renders; the draft is only cleared once the server confirmed the send.

/** Shape of the component's `useRef(false)` guard. */
export type SendRef = { current: boolean };

export type SendFlowOptions = {
  /** Re-entry guard; the component owns it as a ref, tests pass a plain object. */
  sendingRef: SendRef;
  /** Posts the message; resolves `true` once the server accepted it. */
  send: () => Promise<boolean>;
  /** First call only: mark the composer busy. */
  onStart: () => void;
  /** First call only, always: release the busy composer. */
  onSettled: () => void;
};

/**
 * Runs one send at most once at a time (#129).
 *
 * Returns `"blocked"` when a send is already in flight: that call is a no-op
 * and fires no callback. Otherwise resolves `true` when the server accepted
 * the message and `false` when the send failed or threw; a thrown send counts
 * as failed because the caller must keep the draft either way and the
 * workspace owns the Persian error message.
 */
export async function runMessageSend({
  sendingRef,
  send,
  onStart,
  onSettled,
}: SendFlowOptions): Promise<boolean | "blocked"> {
  if (sendingRef.current) return "blocked";
  sendingRef.current = true;
  onStart();
  try {
    return await send();
  } catch {
    return false;
  } finally {
    sendingRef.current = false;
    onSettled();
  }
}

/**
 * Draft to keep after a send attempt (#129): the textarea is cleared only
 * after a confirmed send, and kept verbatim when the send failed.
 */
export function draftAfterSend(draft: string, sent: boolean): string {
  return sent ? "" : draft;
}
