import { describe, expect, it, vi } from "vitest";
import { sendFirstMessage } from "./first-send";
import type { DirectMessage } from "./types";

const saved: DirectMessage = {
  id: "m1",
  senderId: "u1",
  content: "سلام",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("sendFirstMessage (#116)", () => {
  it("opens the support thread before sending and posts into it", async () => {
    const calls: string[] = [];
    const openThread = vi.fn(async () => {
      calls.push("open");
      return { thread: { id: "t1" } };
    });
    const send = vi.fn(async (threadId: string, content: string) => {
      calls.push(`send:${threadId}:${content}`);
      return saved;
    });

    const result = await sendFirstMessage({ content: "سلام", openThread, send });

    expect(calls).toEqual(["open", "send:t1:سلام"]);
    expect(result).toEqual({ threadId: "t1", message: saved });
  });

  it("does not send when the thread cannot be opened", async () => {
    const send = vi.fn();
    await expect(
      sendFirstMessage({
        content: "سلام",
        openThread: async () => {
          throw new Error("offline");
        },
        send,
      }),
    ).rejects.toThrow("offline");
    expect(send).not.toHaveBeenCalled();
  });

  it("propagates a failed send", async () => {
    await expect(
      sendFirstMessage({
        content: "سلام",
        openThread: async () => ({ thread: { id: "t1" } }),
        send: async () => {
          throw new Error("ارسال پیام ناموفق بود.");
        },
      }),
    ).rejects.toThrow("ارسال پیام ناموفق بود.");
  });
});

describe("sendFirstMessage keeps the typed content (#190)", () => {
  it("hands the exact typed content to send after opening the thread", async () => {
    const send = vi.fn(async () => saved);

    await sendFirstMessage({
      content: "سلام\nمعلم",
      openThread: async () => ({ thread: { id: "t1" } }),
      send,
    });

    expect(send).toHaveBeenCalledWith("t1", "سلام\nمعلم");
  });
});
