import { describe, expect, it, vi } from "vitest";
import {
  createExamAutosave,
  hasUnsavedAnswers,
  saveIndicator,
} from "./autosave";

describe("hasUnsavedAnswers", () => {
  it("is false when no answer changed since the last save", () => {
    expect(hasUnsavedAnswers(3, 3)).toBe(false);
  });

  it("is true after one answer changed", () => {
    expect(hasUnsavedAnswers(4, 3)).toBe(true);
  });

  it("is true after several answers changed", () => {
    expect(hasUnsavedAnswers(9, 3)).toBe(true);
  });
});

describe("saveIndicator", () => {
  it("shows the in-flight state while a request runs", () => {
    expect(
      saveIndicator({ saveState: "saving", answersVersion: 3, savedVersion: 3 }),
    ).toBe("saving");
  });

  it("shows saved once the latest answers are persisted", () => {
    expect(
      saveIndicator({ saveState: "idle", answersVersion: 3, savedVersion: 3 }),
    ).toBe("saved");
  });

  it("never shows saved when an edit landed during the request", () => {
    expect(
      saveIndicator({ saveState: "idle", answersVersion: 4, savedVersion: 3 }),
    ).toBe("idle");
  });

  it("never shows saved when several edits landed during the request", () => {
    expect(
      saveIndicator({ saveState: "idle", answersVersion: 8, savedVersion: 3 }),
    ).toBe("idle");
  });

  it("shows error after a failed request, even with no pending edit", () => {
    expect(
      saveIndicator({ saveState: "error", answersVersion: 3, savedVersion: 3 }),
    ).toBe("error");
  });

  it("shows error after a failed request that overlapped edits", () => {
    expect(
      saveIndicator({ saveState: "error", answersVersion: 5, savedVersion: 3 }),
    ).toBe("error");
  });

  it("does not show saved before anything was saved in this session", () => {
    expect(
      saveIndicator({ saveState: "idle", answersVersion: 0, savedVersion: 0 }),
    ).toBe("idle");
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createExamAutosave (#195)", () => {
  it("runs a follow-up save when an edit lands during the in-flight save", async () => {
    let revision = 1;
    let savedRevision = 0;
    const requests: Array<ReturnType<typeof deferred<{ answersSavedAt: string }>>> =
      [];
    const savedRevisions: number[] = [];
    const timestamps: string[] = [];

    const autosave = createExamAutosave({
      save: () => {
        const request = deferred<{ answersSavedAt: string }>();
        requests.push(request);
        return request.promise;
      },
      hasPendingAnswers: () => revision > savedRevision,
      currentRevision: () => revision,
      onSaved: ({ answersSavedAt, savedRevision: saved }) => {
        timestamps.push(answersSavedAt);
        savedRevisions.push(saved);
        savedRevision = saved;
      },
    });

    const run = autosave.flush();
    expect(requests).toHaveLength(1);

    // The student edits another answer while the first request is in flight.
    revision = 2;
    requests[0].resolve({ answersSavedAt: "10:00:01" });
    await tick();

    // The edit is not marked saved and the follow-up save already runs.
    expect(savedRevision).toBe(1);
    expect(requests).toHaveLength(2);
    expect(
      saveIndicator({
        saveState: "idle",
        answersVersion: revision,
        savedVersion: savedRevision,
      }),
    ).toBe("idle");

    requests[1].resolve({ answersSavedAt: "10:00:02" });
    await run;

    expect(savedRevision).toBe(2);
    expect(savedRevisions).toEqual([1, 2]);
    expect(timestamps).toEqual(["10:00:01", "10:00:02"]);
  });

  it("shares one run between concurrent flushes", async () => {
    let savedRevision = 0;
    const request = deferred<{ answersSavedAt: string }>();
    const save = vi.fn(() => request.promise);
    const autosave = createExamAutosave({
      save,
      hasPendingAnswers: () => savedRevision === 0,
      currentRevision: () => 1,
      onSaved: ({ savedRevision: saved }) => {
        savedRevision = saved;
      },
    });

    const first = autosave.flush();
    const second = autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);

    request.resolve({ answersSavedAt: "10:00:01" });
    await Promise.all([first, second]);
    expect(savedRevision).toBe(1);
  });

  it("does nothing when no edit is pending", async () => {
    const save = vi.fn(async () => ({ answersSavedAt: "10:00:01" }));
    const autosave = createExamAutosave({
      save,
      hasPendingAnswers: () => false,
      currentRevision: () => 0,
    });

    await autosave.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it("stops after a failed save and keeps the answers pending", async () => {
    const pending = true;
    const errors: unknown[] = [];
    const request = deferred<{ answersSavedAt: string }>();
    const autosave = createExamAutosave({
      save: () => request.promise,
      hasPendingAnswers: () => pending,
      currentRevision: () => 1,
      onError: (error) => errors.push(error),
    });

    const run = autosave.flush();
    request.reject(new Error("offline"));
    await run;

    expect(errors).toHaveLength(1);
    expect(pending).toBe(true);
  });
});
