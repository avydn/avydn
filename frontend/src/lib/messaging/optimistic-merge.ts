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
 * - `pending-*` rows the server does not know about yet stay right after the
 *   server row they followed locally, so an in-flight message does not jump
 *   below replies that arrived while it was sending,
 * - stale non-pending local rows are dropped (the server deleted/limited them).
 */
export function mergeOptimisticMessages(
  server: DirectMessage[],
  current: DirectMessage[],
): DirectMessage[] {
  const serverIds = new Set(server.map((message) => message.id));
  const pendingAfter = new Map<string, DirectMessage[]>();
  const trailing: DirectMessage[] = [];
  let lastServerId: string | null = null;

  for (const item of current) {
    if (isPendingMessage(item) && !serverIds.has(item.id)) {
      if (lastServerId === null) {
        trailing.push(item);
        continue;
      }
      const rows = pendingAfter.get(lastServerId);
      if (rows) rows.push(item);
      else pendingAfter.set(lastServerId, [item]);
    } else if (serverIds.has(item.id)) {
      lastServerId = item.id;
    }
  }

  if (pendingAfter.size === 0 && trailing.length === 0) return server;

  const merged: DirectMessage[] = [];
  for (const row of server) {
    merged.push(row);
    const pending = pendingAfter.get(row.id);
    if (pending) merged.push(...pending);
  }
  // A pending row whose anchor is gone from the snapshot is kept at the end.
  for (const [anchorId, rows] of pendingAfter) {
    if (!serverIds.has(anchorId)) merged.push(...rows);
  }
  return [...merged, ...trailing];
}
