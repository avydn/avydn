import { describe, expect, it } from "vitest";
import {
  CHAT_HISTORY_PAGE_SIZE,
  hasMoreHistory,
  resolveHistoryItems,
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
