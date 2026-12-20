import { describe, expect, it } from "vitest";
import {
  filterHistoryItems,
  hasHistoryClientFilter,
  historyCounterText,
  matchesHistoryClientFilter,
  showHistoryLimitNote,
} from "./history-filter";
import type { ConversationSummary } from "./types";

function summary(overrides: Partial<ConversationSummary>): ConversationSummary {
  return {
    id: "conv-1",
    subject: "math",
    title: "گفتگو",
    preview: "",
    updatedAt: "2026-12-15T10:00:00.000Z",
    messageCount: 1,
    archivedAt: null,
    ...overrides,
  };
}

describe("chat history client filters (#194)", () => {
  it("detects an active client filter", () => {
    expect(hasHistoryClientFilter({ subject: "", from: "" })).toBe(false);
    expect(hasHistoryClientFilter({ subject: "math", from: "" })).toBe(true);
    expect(hasHistoryClientFilter({ subject: "", from: "2026-12-15" })).toBe(true);
  });

  it("narrows loaded items by subject", () => {
    const items = [
      summary({ id: "a", subject: "math" }),
      summary({ id: "b", subject: "physics" }),
    ];
    expect(
      filterHistoryItems(items, { subject: "physics", from: "" }).map((i) => i.id),
    ).toEqual(["b"]);
  });

  it("compares the ISO timestamp day key with the ISO from day key", () => {
    // Same day, earlier time: included (day keys are equal).
    expect(
      matchesHistoryClientFilter(summary({ updatedAt: "2026-12-15T00:00:01.000Z" }), {
        subject: "",
        from: "2026-12-15",
      }),
    ).toBe(true);
    // Previous day: excluded.
    expect(
      matchesHistoryClientFilter(summary({ updatedAt: "2026-12-14T23:59:59.000Z" }), {
        subject: "",
        from: "2026-12-15",
      }),
    ).toBe(false);
  });

  it("applies both filters together to the loaded page", () => {
    const items = [
      summary({ id: "a", subject: "math", updatedAt: "2026-12-16T08:00:00.000Z" }),
      summary({ id: "b", subject: "math", updatedAt: "2026-12-10T08:00:00.000Z" }),
      summary({ id: "c", subject: "physics", updatedAt: "2026-12-16T08:00:00.000Z" }),
    ];
    expect(
      filterHistoryItems(items, { subject: "math", from: "2026-12-15" }).map(
        (i) => i.id,
      ),
    ).toEqual(["a"]);
  });
});

describe("chat history counter copy (#194)", () => {
  it("shows the server window while more pages exist", () => {
    expect(
      historyCounterText({
        visible: 50,
        loaded: 50,
        total: 120,
        hasMore: true,
        clientFiltered: false,
      }),
    ).toBe("۵۰ از ۱۲۰ گفتگو");
  });

  it("shows the server total once everything is loaded", () => {
    expect(
      historyCounterText({
        visible: 120,
        loaded: 120,
        total: 120,
        hasMore: false,
        clientFiltered: false,
      }),
    ).toBe("۱۲۰ گفتگو یافت شد");
  });

  it("uses the loaded count as denominator when a client filter is active", () => {
    const expected = "۷ از ۵۰ گفتگوی بارگذاری‌شده";
    expect(
      historyCounterText({
        visible: 7,
        loaded: 50,
        total: 120,
        hasMore: true,
        clientFiltered: true,
      }),
    ).toBe(expected);
    // Still the loaded denominator after the rest is loaded: the server total
    // never knows about the client-only filter.
    expect(
      historyCounterText({
        visible: 20,
        loaded: 120,
        total: 120,
        hasMore: false,
        clientFiltered: true,
      }),
    ).toBe("۲۰ از ۱۲۰ گفتگوی بارگذاری‌شده");
  });
});

describe("chat history limitation note (#194)", () => {
  it("warns only while a client filter is active and more pages exist", () => {
    expect(showHistoryLimitNote(true, true)).toBe(true);
    expect(showHistoryLimitNote(true, false)).toBe(false);
    expect(showHistoryLimitNote(false, true)).toBe(false);
    expect(showHistoryLimitNote(false, false)).toBe(false);
  });
});
