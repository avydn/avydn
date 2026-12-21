import { describe, expect, it } from "vitest";
import {
  beginReportRequest,
  invalidateReportRequests,
  isCurrentReportRequest,
  type ReportRequestSequence,
} from "./reload";

// The React wiring (effect, ref, setters) is not component tested: vitest runs
// in `node` and the frontend has no jsdom or @testing-library/react.
// `ReportsWorkspace.tsx` documents the intended behaviour; these tests pin the
// settle rule it relies on, with responses resolving in reverse order.

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Mirrors the workspace: capture the id, await, then write only if current. */
async function applyWhenCurrent(
  sequence: ReportRequestSequence,
  response: Promise<string>,
  applied: string[],
): Promise<void> {
  const requestId = beginReportRequest(sequence);
  const value = await response;
  if (isCurrentReportRequest(sequence, requestId)) applied.push(value);
}

describe("report reload sequence (#250)", () => {
  it("keeps only the newest selection when responses settle in reverse order", async () => {
    const sequence: ReportRequestSequence = { current: 0 };
    const applied: string[] = [];
    const older = deferred<string>();
    const newer = deferred<string>();

    const olderRun = applyWhenCurrent(sequence, older.promise, applied);
    const newerRun = applyWhenCurrent(sequence, newer.promise, applied);

    // The newer selection (e.g. the 90-day period) settles first and the
    // older one (the term) last: the term must not overwrite it.
    newer.resolve("90");
    older.resolve("term");
    await Promise.all([olderRun, newerRun]);

    expect(applied).toEqual(["90"]);
  });

  it("drops every pending write after the effect is invalidated", async () => {
    const sequence: ReportRequestSequence = { current: 0 };
    const applied: string[] = [];
    const inFlight = deferred<string>();

    const run = applyWhenCurrent(sequence, inFlight.promise, applied);
    // Cleanup on period/child switch or unmount.
    invalidateReportRequests(sequence);
    inFlight.resolve("term");
    await run;

    expect(applied).toEqual([]);
  });
});
