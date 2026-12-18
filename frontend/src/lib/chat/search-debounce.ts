// Trailing-edge debounce for the chat sidebar search (#112).
//
// The sidebar effect used to depend on the `onSearch` prop identity: every
// workspace render created a new inline callback, which rescheduled the
// timer, whose run set state, which rendered again => a ~300ms loop of
// GET /conversations until the API answered 429. Keeping the timer in a
// plain object lets the effect depend on the typed query only, and lets the
// node test environment cover the coalescing/cancel behaviour.

/** Delay between the last keystroke and the single search request. */
export const CHAT_SEARCH_DEBOUNCE_MS = 300;

export type DebouncedSearch = {
  /** Restarts the window; only the last query within the delay runs. */
  schedule: (query: string) => void;
  /** Drops the pending run (unmount / query-change cleanup). */
  cancel: () => void;
};

export function createDebouncedSearch(
  run: (query: string) => void,
  delayMs: number = CHAT_SEARCH_DEBOUNCE_MS,
): DebouncedSearch {
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    schedule(query) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        run(query);
      }, delayMs);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}

/**
 * The trimmed query still waiting to be sent, or null when it is already the
 * one the workspace has in effect (#183).
 *
 * The sidebar debounce re-runs whenever the typed value changes, and the
 * parent may hand it a fresh `onSearch` identity every render. Comparing
 * against the last *sent* value keeps re-runs for the same term from issuing
 * duplicate GET /conversations requests, and makes the initial mount (empty
 * query, already loaded by the workspace) a no-op.
 */
export function nextSearchToSend(
  lastSent: string,
  rawQuery: string,
): string | null {
  const query = rawQuery.trim();
  return query === lastSent ? null : query;
}

export type SearchDispatcher = {
  /** Queues the trimmed query unless it already reached the workspace. */
  push: (rawQuery: string) => void;
  /** Drops the pending run (query-change cleanup / unmount). */
  cancel: () => void;
};

/**
 * Debounced search with a last-sent gate (#183). The sidebar effect re-runs on
 * every typed value, and the parent may hand it a fresh callback identity on
 * each render: pushing the same term again must not issue another
 * GET /conversations. The initial empty push is a no-op because the workspace
 * already loads the unfiltered query on mount.
 */
export function createSearchDispatcher(
  run: (query: string) => void,
  delayMs: number = CHAT_SEARCH_DEBOUNCE_MS,
): SearchDispatcher {
  let lastSent = "";
  const debounced = createDebouncedSearch((query: string) => {
    lastSent = query;
    run(query);
  }, delayMs);

  return {
    push(rawQuery) {
      const next = nextSearchToSend(lastSent, rawQuery);
      if (next === null) return;
      debounced.schedule(next);
    },
    cancel() {
      debounced.cancel();
    },
  };
}
