import { describe, expect, it } from "vitest";
import { applyLatestResponse } from "./reload";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("study reload sequencing (#249)", () => {
  it("keeps the newest response when the older request settles last", async () => {
    let current = 0;
    const applied: string[] = [];
    const first = deferred<string>();
    const second = deferred<string>();

    const firstSeq = ++current;
    const firstRun = applyLatestResponse(
      firstSeq,
      () => current,
      first.promise,
      (value) => applied.push(value),
    );
    const secondSeq = ++current;
    const secondRun = applyLatestResponse(
      secondSeq,
      () => current,
      second.promise,
      (value) => applied.push(value),
    );

    // Reverse settle order: the newer request resolves first, the older one
    // after it and must be dropped instead of overwriting the newer data.
    second.resolve("new");
    await secondRun;
    first.resolve("old");
    await firstRun;

    expect(applied).toEqual(["new"]);
  });

  it("drops every write once the request is invalidated (unmount)", async () => {
    let current = 1;
    const applied: string[] = [];
    const pending = deferred<string>();

    const run = applyLatestResponse(
      1,
      () => current,
      pending.promise,
      (value) => applied.push(value),
    );
    // The effect cleanup invalidates the in-flight request on unmount.
    current += 1;
    pending.resolve("late");
    await run;

    expect(applied).toEqual([]);
  });

  it("surfaces an error only from the latest request", async () => {
    let current = 0;
    const stale = deferred<string>();
    const latest = deferred<string>();

    const staleSeq = ++current;
    const staleRun = applyLatestResponse(
      staleSeq,
      () => current,
      stale.promise,
      () => undefined,
    );
    const latestSeq = ++current;
    const latestRun = applyLatestResponse(
      latestSeq,
      () => current,
      latest.promise,
      () => undefined,
    );

    stale.reject(new Error("old failure"));
    latest.resolve("ok");
    // A stale rejection is swallowed: the newer request already won.
    await expect(staleRun).resolves.toBeUndefined();
    await latestRun;

    const currentFailure = deferred<string>();
    const currentSeq = ++current;
    const currentRun = applyLatestResponse(
      currentSeq,
      () => current,
      currentFailure.promise,
      () => undefined,
    );
    currentFailure.reject(new Error("current failure"));
    await expect(currentRun).rejects.toThrow("current failure");
  });
});
