// Pagination helpers for the full chat-history page (#135).
//
// The page used to always request page 1 with pageSize 50, so conversations
// beyond the first 50 were unreachable. Keeping the reset/append decision pure
// lets the node test environment cover it without a DOM.

import type { ConversationPage, ConversationSummary } from "./types";

/** The server clamps pageSize to 50 (ListConversationsQueryDto). */
export const CHAT_HISTORY_PAGE_SIZE = 50;

/** Page size of the chat sidebar conversation list (#183). */
export const CHAT_SIDEBAR_PAGE_SIZE = 20;

/** One page of the chat sidebar conversation list (#233). */
export type SidebarListQuery = {
  q: string;
  page: number;
  pageSize: number;
  archived: false;
};

/**
 * Request for the chat sidebar list (#233). The sidebar only ever shows active
 * conversations, so the filter is part of the request itself: without it the
 * API also returns archived rows and the post-turn head refresh merges a just
 * archived conversation back into the list. `/chat/history` has its own
 * archived toggle and does not use this helper.
 */
export function sidebarListQuery(query: string, page: number): SidebarListQuery {
  return {
    q: query,
    page,
    pageSize: CHAT_SIDEBAR_PAGE_SIZE,
    archived: false,
  };
}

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

/** Identity of one sidebar list request (#183). */
export type HistoryRequest = {
  seq: number;
  query: string;
};

/**
 * Whether a response still belongs to the latest list request (#183). Async
 * callers capture this identity before awaiting: a post-turn head refresh for
 * an old query must never merge into the list of a newer search.
 */
export function isCurrentHistoryRequest(
  request: HistoryRequest,
  latest: HistoryRequest,
): boolean {
  return request.seq === latest.seq && request.query === latest.query;
}

/**
 * Whether the server still has rows beyond the loaded window (#183). Derived
 * from the page window instead of the merged list length, so head refreshes
 * and extra loaded pages cannot drift it.
 */
export function hasMoreInWindow(
  window: HistoryWindow,
  total: number,
  pageSize: number = CHAT_SIDEBAR_PAGE_SIZE,
): boolean {
  return window.page * pageSize < total;
}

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
 * Records a successful page-1 replace (#183): the list now holds exactly page
 * 1, so the window must follow it back. Without the rewind, a manual retry
 * while page 2 was loaded leaves `hasMoreInWindow` hiding "بیشتر" with rows
 * still unloaded, and the next "بیشتر" would request page 3 over a page-1
 * list. Like `loadedWindow`, it is guarded by query: a response that settles
 * after a newer search must never rewind that search's window.
 */
export function firstPageWindow(
  current: HistoryWindow,
  query: string,
): HistoryWindow {
  if (current.query !== query || current.page === 1) return current;
  return { query, page: 1 };
}

/**
 * Refreshes the head of the list after a turn/metadata change while keeping
 * the pages loaded with "بیشتر" (#183): the head follows the server order
 * (lastMessageAt desc, so the active conversation moves to the top after a
 * turn) and rows outside page 1 are appended untouched. A query change
 * replaces the list via `resolveHistoryItems(..., "reset")`.
 */
export function mergeHistoryHead(
  current: ConversationSummary[],
  incoming: ConversationSummary[],
): ConversationSummary[] {
  if (current.length === 0) return incoming;
  const incomingIds = new Set(incoming.map((item) => item.id));
  return [...incoming, ...current.filter((item) => !incomingIds.has(item.id))];
}
