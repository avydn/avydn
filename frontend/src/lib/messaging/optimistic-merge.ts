// Server snapshot + local optimistic rows for the messaging poll (#191).
//
// A poll used to overwrite `messages` with the server response, so a message
// still being sent (only local, id `pending-*`) vanished for a moment. The
// merge keeps pending rows until `handleSend` replaces them with the saved
// message, while the server stays the source of truth for everything else.

import type { DirectMessage } from "./types";

/** Local row whose send has not been confirmed by the server yet. */
export function isPendingMessage(message: DirectMessage): boolean {
  return message.id.startsWith("pending-");
}

/**
 * Merges a polled server snapshot with the current local list (#191):
 * - the server order/content wins for every server row (no duplicates),
 * - `pending-*` rows the server does not know about yet are appended in
 *   their local order so an in-flight message never disappears,
 * - stale non-pending local rows are dropped (the server deleted/limited them).
 */
export function mergeOptimisticMessages(
  server: DirectMessage[],
  current: DirectMessage[],
): DirectMessage[] {
  const serverIds = new Set(server.map((message) => message.id));
  const pending = current.filter(
    (message) => isPendingMessage(message) && !serverIds.has(message.id),
  );
  return pending.length === 0 ? server : [...server, ...pending];
}
