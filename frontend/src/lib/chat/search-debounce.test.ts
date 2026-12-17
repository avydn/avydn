import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_SEARCH_DEBOUNCE_MS,
  createDebouncedSearch,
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
