import { describe, expect, it } from "vitest";
import { resolveTurnOutcome, runMetaRefresh } from "./turn-outcome";
import { ChatError } from "./types";

const settled = {
  error: null,
  aborted: false,
  current: true,
  stalled: false,
};

function abortError(): Error {
  return Object.assign(new Error("aborted"), { name: "AbortError" });
}

describe("chat turn outcome (#132)", () => {
  it("keeps the successful turn when the metadata refresh fails", async () => {
    expect(resolveTurnOutcome(settled)).toEqual({ kind: "success" });
    await expect(
      runMetaRefresh(() => Promise.reject(new Error("history 500"))),
    ).resolves.toBe(false);
  });

  it("reports a metadata refresh that succeeds", async () => {
    await expect(runMetaRefresh(() => Promise.resolve())).resolves.toBe(true);
  });

  it("reports a real send failure with its ChatError", () => {
    const error = new ChatError(
      "LLM_UNAVAILABLE",
      "معلم هوشمند در دسترس نیست.",
    );
    expect(resolveTurnOutcome({ ...settled, error })).toEqual({
      kind: "failure",
      chatError: error,
    });
  });

  it("reports a transport failure without a ChatError", () => {
    expect(
      resolveTurnOutcome({ ...settled, error: new TypeError("fetch failed") }),
    ).toEqual({ kind: "failure", chatError: null });
  });

  it("stays silent for an aborted turn", () => {
    expect(
      resolveTurnOutcome({ ...settled, error: abortError(), aborted: true }),
    ).toEqual({ kind: "silent" });
  });

  it("reports a stalled stream as a retryable stall", () => {
    expect(
      resolveTurnOutcome({
        ...settled,
        error: abortError(),
        aborted: true,
        stalled: true,
      }),
    ).toEqual({ kind: "stall" });
  });

  it("stays silent when a failed turn was superseded", () => {
    expect(
      resolveTurnOutcome({ ...settled, error: new Error("boom"), current: false }),
    ).toEqual({ kind: "silent" });
  });

  it("stays silent when a stalled turn was superseded", () => {
    expect(
      resolveTurnOutcome({
        ...settled,
        error: abortError(),
        aborted: true,
        current: false,
        stalled: true,
      }),
    ).toEqual({ kind: "silent" });
  });

  it("never reports success for an aborted or superseded turn", () => {
    expect(resolveTurnOutcome({ ...settled, current: false })).toEqual({
      kind: "silent",
    });
    expect(resolveTurnOutcome({ ...settled, aborted: true })).toEqual({
      kind: "silent",
    });
  });
});
