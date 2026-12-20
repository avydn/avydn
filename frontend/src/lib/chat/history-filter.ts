// Client-side filters of the full chat-history page (#194).
//
// The list endpoint only supports `q`, `page`, `pageSize` and `archived`, so
// the subject and "from date" filters can only narrow the pages that have
// already been loaded. Keeping that logic pure makes the counter/limitation
// copy testable in the node environment, without a DOM.

import { toFaDigits } from "@/lib/calendar/jalali";
import type { ConversationSummary } from "./types";

/** Client-only filters: empty string means "inactive". */
export type HistoryClientFilter = {
  subject: string;
  /** ISO day key (YYYY-MM-DD), as stored by `from`. */
  from: string;
};

/** Whether any client-only filter narrows the loaded page(s). */
export function hasHistoryClientFilter(filter: HistoryClientFilter): boolean {
  return filter.subject !== "" || filter.from !== "";
}

/** One conversation against the client-only filters. */
export function matchesHistoryClientFilter(
  item: ConversationSummary,
  filter: HistoryClientFilter,
): boolean {
  if (filter.subject && item.subject !== filter.subject) return false;
  // `updatedAt` is a full ISO timestamp while `from` is an ISO day key, so
  // compare day keys (both YYYY-MM-DD) instead of a timestamp to a date.
  if (filter.from && item.updatedAt.slice(0, 10) < filter.from) return false;
  return true;
}

/** The loaded conversations that survive the client-only filters. */
export function filterHistoryItems(
  items: ConversationSummary[],
  filter: HistoryClientFilter,
): ConversationSummary[] {
  return items.filter((item) => matchesHistoryClientFilter(item, filter));
}

export type HistoryCounterInput = {
  /** Rows rendered after the client-only filters. */
  visible: number;
  /** Rows already loaded from the server. */
  loaded: number;
  /** Server total for the current query/archived window. */
  total: number;
  hasMore: boolean;
  /** Whether a client-only filter is active. */
  clientFiltered: boolean;
};

/**
 * The "X ..." counter, always consistent with what is rendered:
 * - with a client filter, the denominator is the loaded page(s), because the
 *   server total does not know about that filter;
 * - without one, the server window is shown ("X از Y" until everything is
 *   loaded, then "Y گفتگو یافت شد").
 */
export function historyCounterText({
  visible,
  loaded,
  total,
  hasMore,
  clientFiltered,
}: HistoryCounterInput): string {
  if (clientFiltered) {
    return `${toFaDigits(visible)} از ${toFaDigits(loaded)} گفتگوی بارگذاری‌شده`;
  }
  if (hasMore) {
    return `${toFaDigits(loaded)} از ${toFaDigits(total)} گفتگو`;
  }
  return `${toFaDigits(total)} گفتگو یافت شد`;
}

/**
 * The limitation note is only honest while more pages exist: with everything
 * loaded, the client filter did see the whole history.
 */
export function showHistoryLimitNote(
  clientFiltered: boolean,
  hasMore: boolean,
): boolean {
  return clientFiltered && hasMore;
}
