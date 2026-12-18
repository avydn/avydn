import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_SEARCH_DEBOUNCE_MS,
  createDebouncedSearch,
  createSearchDispatcher,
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

describe("chat sidebar search dispatcher (#183)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("skips the initial mount query the workspace already loaded", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    dispatcher.push("");
    dispatcher.push("   ");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS * 2);

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("sends a repeated query once across effect re-runs", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    // Every render/effect re-run pushes the same typed value again.
    for (let render = 0; render < 5; render += 1) {
      dispatcher.push("ریاضی");
      vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    }

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("ریاضی");
  });

  it("coalesces typing into one request with the final q", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    for (const typed of ["ر", "ریا", "ریاض", "ریاضی"]) {
      dispatcher.push(typed);
      vi.advanceTimersByTime(100);
    }
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("ریاضی");
  });

  it("sends again only after the trimmed query really changes", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    dispatcher.push("ریاضی");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    dispatcher.push("ریاضی ");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    dispatcher.push("فیزیک");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);

    expect(onSearch.mock.calls).toEqual([["ریاضی"], ["فیزیک"]]);
  });

  it("clearing the box resets to the unfiltered query", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    dispatcher.push("ریاضی");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    dispatcher.push("  ");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);

    expect(onSearch.mock.calls).toEqual([["ریاضی"], [""]]);
  });

  it("does not mark a cancelled query as sent", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const dispatcher = createSearchDispatcher(onSearch);

    dispatcher.push("ریاضی");
    dispatcher.cancel();
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    expect(onSearch).not.toHaveBeenCalled();

    dispatcher.push("ریاضی");
    vi.advanceTimersByTime(CHAT_SEARCH_DEBOUNCE_MS);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});

describe("nextSearchToSend", () => {
  it("trims and compares against the last sent query", () => {
    expect(nextSearchToSend("", "")).toBeNull();
    expect(nextSearchToSend("ریاضی", "ریاضی ")).toBeNull();
    expect(nextSearchToSend("ریاضی", "فیزیک")).toBe("فیزیک");
    expect(nextSearchToSend("ریاضی", "  ")).toBe("");
  });
});
