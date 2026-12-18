import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_SEARCH_DEBOUNCE_MS,
  createDebouncedSearch,
  nextSearchToSend,
} from "./search-debounce";

describe("chat sidebar search debounce (#112)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs once, 300ms after the query", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const debounced = createDebouncedSearch(run);

    debounced.schedule("ریاضی");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS - 1);
    expect(run).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("ریاضی");
  });

  it("coalesces consecutive queries into one final run", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const debounced = createDebouncedSearch(run);

    debounced.schedule("ریا");
    vi.advanceTimersByTime(100);
    debounced.schedule("ریاضی");
    vi.advanceTimersByTime(100);
    debounced.schedule("ریاضی ");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS - 1);
    expect(run).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("ریاضی ");
  });

  it("cancel drops the pending run (unmount path)", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const debounced = createDebouncedSearch(run);

    debounced.schedule("ریاضی");
    debounced.cancel();
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS * 2);

    expect(run).not.toHaveBeenCalled();
  });

  it("schedules again after a completed run", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const debounced = createDebouncedSearch(run);

    debounced.schedule("اول");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    debounced.schedule("دوم");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);

    expect(run.mock.calls).toEqual([["اول"], ["دوم"]]);
  });
});

describe("chat sidebar search send gate (#183)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends a repeated query once across fresh onSearch identities", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    // Mirrors ChatSidebar: one lastSent value survives effect re-runs, while
    // every render hands the debounce a fresh onSearch closure.
    let lastSent = "";
    const debounce = createDebouncedSearch((query: string) => {
      const next = nextSearchToSend(lastSent, query);
      if (next === null) return;
      lastSent = next;
      onSearch(next);
    });

    for (let render = 0; render < 5; render += 1) {
      const next = nextSearchToSend(lastSent, "ریاضی");
      if (next !== null) debounce.schedule(next);
      vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    }

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("ریاضی");
  });

  it("skips the initial mount query the workspace already loaded", () => {
    expect(nextSearchToSend("", "")).toBeNull();
    expect(nextSearchToSend("", "   ")).toBeNull();
  });

  it("coalesces typing into one request with the final q", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    let lastSent = "";
    const debounce = createDebouncedSearch((query: string) => {
      const next = nextSearchToSend(lastSent, query);
      if (next === null) return;
      lastSent = next;
      onSearch(next);
    });

    for (const typed of ["ر", "ریا", "ریاض", "ریاضی"]) {
      const next = nextSearchToSend(lastSent, typed);
      if (next !== null) debounce.schedule(next);
      vi.advanceTimersByTime(100);
    }
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("ریاضی");
  });

  it("sends again only after the trimmed query really changes", () => {
    expect(nextSearchToSend("ریاضی", "ریاضی ")).toBeNull();
    expect(nextSearchToSend("ریاضی", "فیزیک")).toBe("فیزیک");
    // Clearing the box must reset the list to the unfiltered query.
    expect(nextSearchToSend("ریاضی", "  ")).toBe("");
  });
});
