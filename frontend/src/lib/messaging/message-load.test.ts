import { describe, expect, it } from "vitest";
import {
  beginLoad,
  invalidateLoads,
  isCurrentLoad,
  nextPollFailures,
  type LoadSequence,
} from "./message-load";

// The React wiring itself (effects, refs, skeleton state) is not component
// tested: vitest runs in `node` and the frontend has no jsdom or
// @testing-library/react. `MessagingWorkspace.tsx` documents the intended
// behaviour; these tests pin the pure sequence/backoff rules it relies on.

describe("load sequence (#191)", () => {
  it("makes only the newest request current", () => {
    const sequence: LoadSequence = { current: 0 };
    const first = beginLoad(sequence);
    const second = beginLoad(sequence);

    expect(isCurrentLoad(sequence, first)).toBe(false);
    expect(isCurrentLoad(sequence, second)).toBe(true);
  });

  it("supersedes an in-flight request on invalidate", () => {
    const sequence: LoadSequence = { current: 0 };
    const request = beginLoad(sequence);

    invalidateLoads(sequence);

    expect(isCurrentLoad(sequence, request)).toBe(false);
  });

  it("accepts a request begun after an invalidate again", () => {
    const sequence: LoadSequence = { current: 0 };
    beginLoad(sequence);
    invalidateLoads(sequence);
    const next = beginLoad(sequence);

    expect(isCurrentLoad(sequence, next)).toBe(true);
  });
});

describe("nextPollFailures (#191)", () => {
  it("resets after a full success", () => {
    expect(nextPollFailures(3, "ok", true)).toBe(0);
  });

  it("widens the backoff after a failed message load", () => {
    expect(nextPollFailures(1, "failed", true)).toBe(2);
    expect(nextPollFailures(1, "failed", false)).toBe(2);
  });

  it("does not widen the backoff when only the thread refresh fails", () => {
    expect(nextPollFailures(2, "ok", false)).toBe(2);
  });

  it("leaves the backoff untouched for a superseded poll", () => {
    expect(nextPollFailures(2, "superseded", true)).toBe(2);
    expect(nextPollFailures(2, "superseded", false)).toBe(2);
  });
});
