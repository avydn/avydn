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

/** Query + page window of the sidebar conversation list (#183). */
export type HistoryWindow = {
  query: string;
  page: number;
};

/**
 * Applies a search. Only an actually different query starts a new window at
 * page 1; repeating the current query keeps every page loaded with "بیشتر".
 */
export function searchWindow(
  current: HistoryWindow,
  query: string,
): HistoryWindow {
  if (current.query === query) return current;
  return { query, page: 1 };
}

/**
 * Records a loaded page without ever rewinding: a late response from an
 * older page must not discard pages that were loaded after it.
 */
export function loadedWindow(
  current: HistoryWindow,
  page: number,
): HistoryWindow {
  if (page <= current.page) return current;
  return { ...current, page };
}

/**
 * Refreshes the head of the list after a turn/metadata change while keeping
 * the pages loaded with "بیشتر" (#183): page-1 rows are updated in place,
 * new conversations go first, and rows outside page 1 are untouched (a
 * query change replaces the list via `resolveHistoryItems(..., "reset")`).
 */
export function mergeHistoryHead(
  current: ConversationSummary[],
  incoming: ConversationSummary[],
): ConversationSummary[] {
  if (current.length === 0) return incoming;
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const seen = new Set(current.map((item) => item.id));
  const fresh = incoming.filter((item) => !seen.has(item.id));
  const updated = current.map((item) => incomingById.get(item.id) ?? item);
  return [...fresh, ...updated];
}
