import { describe, expect, it, vi } from "vitest";
import { draftAfterSend, runMessageSend, type SendFlowOptions } from "./send-flow";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(overrides: Partial<SendFlowOptions> = {}) {
  const sendingRef = { current: false };
  const options: SendFlowOptions = {
    sendingRef,
    send: vi.fn().mockResolvedValue(true),
    onStart: vi.fn(),
    onSettled: vi.fn(),
    ...overrides,
  };
  return { sendingRef, options };
}

describe("runMessageSend (#129)", () => {
  it("blocks a second send while the first one is in flight", async () => {
    const pending = deferred<boolean>();
    const { sendingRef, options } = setup({
      send: vi.fn().mockReturnValue(pending.promise),
    });

    const first = runMessageSend(options);
    // Second submit before the first settles, as a double click would.
    const second = await runMessageSend(options);

    expect(second).toBe("blocked");
    expect(sendingRef.current).toBe(true);
    expect(options.send).toHaveBeenCalledTimes(1);
    expect(options.onStart).toHaveBeenCalledTimes(1);

    pending.resolve(true);
    await expect(first).resolves.toBe(true);
    expect(sendingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });

  it("does not fire callbacks for a blocked call", async () => {
    const pending = deferred<boolean>();
    const { options } = setup({ send: vi.fn().mockReturnValue(pending.promise) });

    const first = runMessageSend(options);
    await runMessageSend(options);
    pending.resolve(true);
    await first;

    expect(options.onStart).toHaveBeenCalledTimes(1);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });

  it("releases the guard after settling so the next send is allowed", async () => {
    const { sendingRef, options } = setup();

    await expect(runMessageSend(options)).resolves.toBe(true);
    await expect(runMessageSend(options)).resolves.toBe(true);

    expect(sendingRef.current).toBe(false);
    expect(options.send).toHaveBeenCalledTimes(2);
  });

  it("resolves false when the send fails, without touching the guard state", async () => {
    const { sendingRef, options } = setup({
      send: vi.fn().mockResolvedValue(false),
    });

    await expect(runMessageSend(options)).resolves.toBe(false);
    expect(sendingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });

  it("treats a thrown send as failure and still releases the guard", async () => {
    const { sendingRef, options } = setup({
      send: vi.fn().mockRejectedValue(new Error("offline")),
    });

    await expect(runMessageSend(options)).resolves.toBe(false);
    expect(sendingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });
});

describe("draftAfterSend (#129)", () => {
  it("keeps the typed text when the send failed", () => {
    expect(draftAfterSend("سلام معلم", false)).toBe("سلام معلم");
  });

  it("clears the text only after a successful send", () => {
    expect(draftAfterSend("سلام معلم", true)).toBe("");
  });
});
