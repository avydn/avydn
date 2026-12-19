import { describe, expect, it, vi } from "vitest";
import { sendInThread } from "./send-in-thread";
import type { DirectMessage } from "./types";

const saved: DirectMessage = {
  id: "m1",
  senderId: "u1",
  content: "سلام\nمعلم",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("sendInThread (#190)", () => {
  it("posts into the selected thread without opening another", async () => {
    const openThread = vi.fn();
    const send = vi.fn(async () => saved);

    await expect(
      sendInThread({ activeId: "t1", content: "سلام\nمعلم", openThread, send }),
    ).resolves.toEqual({ threadId: "t1", message: saved });
    expect(openThread).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith("t1", "سلام\nمعلم");
  });

  it("opens the support thread first when no thread is selected", async () => {
    const openThread = vi.fn(async () => ({ thread: { id: "t9" } }));
    const send = vi.fn(async () => saved);

    await expect(
      sendInThread({ activeId: null, content: "سلام\nمعلم", openThread, send }),
    ).resolves.toEqual({ threadId: "t9", message: saved });
    expect(openThread).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("t9", "سلام\nمعلم");
  });
});
