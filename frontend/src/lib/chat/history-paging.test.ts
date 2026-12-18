import { describe, expect, it } from "vitest";
import {
  CHAT_HISTORY_PAGE_SIZE,
  CHAT_SIDEBAR_PAGE_SIZE,
  hasMoreHistory,
  hasMoreInWindow,
  isCurrentHistoryRequest,
  loadedWindow,
  mergeHistoryHead,
  resolveHistoryItems,
  searchWindow,
} from "./history-paging";
import type { ConversationPage, ConversationSummary } from "./types";

function summary(id: string): ConversationSummary {
  return {
    id,
    subject: "math",
    title: `گفتگو ${id}`,
    preview: "",
    updatedAt: "2026-01-01T00:00:00.000Z",
    messageCount: 1,
    archivedAt: null,
  };
}

function page(overrides: Partial<ConversationPage>): ConversationPage {
  return {
    items: [],
    total: 0,
    page: 1,
    pageSize: CHAT_HISTORY_PAGE_SIZE,
    ...overrides,
  };
}

describe("chat history pagination (#135)", () => {
  it("reset replaces the loaded list (query / archived change)", () => {
    const current = [summary("a"), summary("b")];
    const incoming = [summary("c")];
    expect(resolveHistoryItems(current, incoming, "reset")).toEqual(incoming);
  });

  it("append keeps order and adds the next page", () => {
    const current = [summary("a"), summary("b")];
    const incoming = [summary("c"), summary("d")];
    expect(resolveHistoryItems(current, incoming, "append").map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("append drops ids already loaded (items shift between pages)", () => {
    const current = [summary("a"), summary("b")];
    const incoming = [summary("b"), summary("c")];
    expect(resolveHistoryItems(current, incoming, "append").map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("append of an empty page keeps the list", () => {
    const current = [summary("a")];
    expect(resolveHistoryItems(current, [], "append")).toEqual(current);
  });

  it("reports more while a full page leaves rows on the server", () => {
    expect(
      hasMoreHistory(page({ items: [summary("a")], total: 60 })),
    ).toBe(true);
  });

  it("stops on the last page even with 60+ conversations", () => {
    expect(
      hasMoreHistory(
        page({
          items: [summary("a")],
          page: 2,
          total: 60,
        }),
      ),
    ).toBe(false);
  });

  it("stops on an empty page even if total still claims more", () => {
    expect(
      hasMoreHistory(page({ items: [], page: 2, total: 60 })),
    ).toBe(false);
  });
});

describe("chat history window (#183)", () => {
  it("keeps loaded pages when the same query is searched again", () => {
    const loaded = { query: "ریاضی", page: 3 };
    expect(searchWindow(loaded, "ریاضی")).toBe(loaded);
  });

  it("starts a different query from page 1", () => {
    expect(searchWindow({ query: "ریاضی", page: 3 }, "فیزیک")).toEqual({
      query: "فیزیک",
      page: 1,
    });
  });

  it("never rewinds after a late page response", () => {
    const loaded = { query: "ریاضی", page: 3 };
    expect(loadedWindow(loaded, 2)).toBe(loaded);
  });

  it("advances the window with the loaded page", () => {
    expect(loadedWindow({ query: "ریاضی", page: 1 }, 2)).toEqual({
      query: "ریاضی",
      page: 2,
    });
  });

  it("head refresh follows the server order and keeps extra pages after it", () => {
    const current = [summary("a"), summary("b"), summary("c")];
    const incoming = [{ ...summary("a"), title: "عنوان تازه" }, summary("d")];
    const merged = mergeHistoryHead(current, incoming);
    // Page-1 order (lastMessageAt desc) wins; older loaded rows are appended.
    expect(merged.map((item) => item.id)).toEqual(["a", "d", "b", "c"]);
    expect(merged[0].title).toBe("عنوان تازه");
  });

  it("moves the active conversation to the top after a turn", () => {
    const current = [summary("a"), summary("b"), summary("c")];
    // The server sorts by lastMessageAt desc: b just got the new message.
    const incoming = [summary("b"), summary("a")];
    expect(mergeHistoryHead(current, incoming).map((item) => item.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("starts from the incoming head when nothing was loaded yet", () => {
    const incoming = [summary("a")];
    expect(mergeHistoryHead([], incoming)).toBe(incoming);
  });

  it("keeps the loaded rows when the head refresh is empty", () => {
    expect(mergeHistoryHead([summary("a")], []).map((item) => item.id)).toEqual([
      "a",
    ]);
  });

  it("accepts a response only while its request is still the latest", () => {
    const request = { seq: 3, query: "ریاضی" };
    expect(
      isCurrentHistoryRequest(request, { seq: 3, query: "ریاضی" }),
    ).toBe(true);
    // Same query, but a newer first-page request superseded it.
    expect(
      isCurrentHistoryRequest(request, { seq: 4, query: "ریاضی" }),
    ).toBe(false);
    // Same sequence, but the query window already moved.
    expect(
      isCurrentHistoryRequest(request, { seq: 3, query: "فیزیک" }),
    ).toBe(false);
    // Both moved: a stale head refresh must not restore the old list.
    expect(
      isCurrentHistoryRequest(request, { seq: 4, query: "فیزیک" }),
    ).toBe(false);
  });

  it("reports more from the page window, not the merged list length", () => {
    expect(
      hasMoreInWindow({ query: "", page: 1 }, CHAT_SIDEBAR_PAGE_SIZE + 1),
    ).toBe(true);
    expect(
      hasMoreInWindow({ query: "", page: 1 }, CHAT_SIDEBAR_PAGE_SIZE),
    ).toBe(false);
    // Extra loaded pages advance the window instead of shrinking the list.
    expect(
      hasMoreInWindow(
        { query: "", page: 2 },
        CHAT_SIDEBAR_PAGE_SIZE * 2 + 1,
      ),
    ).toBe(true);
    expect(
      hasMoreInWindow({ query: "", page: 2 }, CHAT_SIDEBAR_PAGE_SIZE * 2),
    ).toBe(false);
  });
});
