// Pagination helpers for the full chat-history page (#135).
//
// The page used to always request page 1 with pageSize 50, so conversations
// beyond the first 50 were unreachable. Keeping the reset/append decision
// pure lets the node test environment cover it without a DOM.

import type { ConversationPage, ConversationSummary } from "./types";

/** The server clamps pageSize to 50 (ListConversationsQueryDto). */
export const CHAT_HISTORY_PAGE_SIZE = 50;

export type HistoryPageMode = "reset" | "append";

/**
 * Folds a server page into the visible list:
 * - `reset` replaces it (the debounced query or the archived filter changed),
 * - `append` adds the next page, skipping ids already loaded (a conversation
 *   can shift between pages while the list is open, e.g. after an update).
 */
export function resolveHistoryItems(
  current: ConversationSummary[],
  incoming: ConversationSummary[],
  mode: HistoryPageMode,
): ConversationSummary[] {
  if (mode === "reset") return incoming;
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !seen.has(item.id))];
}

/**
 * Whether another page exists. Uses the server's own page/pageSize/total so
 * de-duplicated appends cannot keep a "more" button alive forever, and an
 * empty page always ends the list.
 */
export function hasMoreHistory(
  result: Pick<ConversationPage, "items" | "page" | "pageSize" | "total">,
): boolean {
  return result.items.length > 0 && result.page * result.pageSize < result.total;
}
