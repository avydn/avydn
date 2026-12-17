import { describe, expect, it } from "vitest";
import { shouldSaveDrafts } from "./drafts";
import type { AttemptAnswerDraft } from "./types";

const draft: AttemptAnswerDraft = {
  examQuestionId: "eq-1",
  selectedKey: "A",
  essayText: null,
};

describe("shouldSaveDrafts", () => {
  it("skips saving when there is no draft", () => {
    expect(shouldSaveDrafts([])).toBe(false);
  });

  it("saves once at least one draft exists", () => {
    expect(shouldSaveDrafts([draft])).toBe(true);
  });

  it("still saves a draft whose answer is blank", () => {
    expect(
      shouldSaveDrafts([{ ...draft, selectedKey: null, essayText: null }]),
    ).toBe(true);
  });
});
