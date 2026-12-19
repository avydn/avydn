import { describe, expect, it, vi } from "vitest";
import { startSupportThread } from "./start-thread";
import type { ThreadSummary } from "./types";

const thread: ThreadSummary = {
  id: "t1",
  subject: "پشتیبانی",
  lastMessageAt: "2026-01-01T00:00:00.000Z",
  unreadCount: 0,
  preview: "",
  participants: [],
};

describe("startSupportThread (#190)", () => {
  it("returns the opened support thread", async () => {
    const openThread = vi.fn(async () => ({ thread }));

    await expect(startSupportThread(openThread)).resolves.toEqual({
      status: "started",
      thread,
    });
    expect(openThread).toHaveBeenCalledTimes(1);
  });

  it("reports a creation failure and allows a retry that succeeds", async () => {
    const offline = new Error("offline");
    let attempts = 0;
    const openThread = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw offline;
      return { thread };
    });

    await expect(startSupportThread(openThread)).resolves.toEqual({
      status: "failed",
      error: offline,
    });
    await expect(startSupportThread(openThread)).resolves.toEqual({
      status: "started",
      thread,
    });
    expect(openThread).toHaveBeenCalledTimes(2);
  });
});
