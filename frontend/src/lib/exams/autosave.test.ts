import { describe, expect, it } from "vitest";
import { hasUnsavedAnswers, saveIndicator } from "./autosave";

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
