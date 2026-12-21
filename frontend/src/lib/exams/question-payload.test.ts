import { describe, expect, it } from "vitest";
import {
  BLANK_CORRECT_CHOICE_ERROR,
  resolveMultipleChoiceSelection,
} from "./question-payload";
import type { QuestionChoice } from "./types";

const choices: QuestionChoice[] = [
  { key: "a", text: "۲" },
  { key: "b", text: "" },
  { key: "c", text: "۴" },
];

describe("resolveMultipleChoiceSelection", () => {
  it("rejects a correct key whose choice text is blank", () => {
    expect(resolveMultipleChoiceSelection(choices, "b")).toEqual({
      ok: false,
      error: BLANK_CORRECT_CHOICE_ERROR,
    });
  });

  it("drops blank non-correct choices and keeps the selected key", () => {
    expect(resolveMultipleChoiceSelection(choices, "a")).toEqual({
      ok: true,
      choices: [
        { key: "a", text: "۲" },
        { key: "c", text: "۴" },
      ],
      correctKey: "a",
    });
  });

  it("treats a whitespace-only choice text as blank", () => {
    expect(
      resolveMultipleChoiceSelection(
        [
          { key: "a", text: "   " },
          { key: "b", text: "۳" },
        ],
        "a",
      ),
    ).toEqual({ ok: false, error: BLANK_CORRECT_CHOICE_ERROR });
  });

  it("rejects a correct key that is not among the choices", () => {
    expect(resolveMultipleChoiceSelection(choices, "z")).toEqual({
      ok: false,
      error: BLANK_CORRECT_CHOICE_ERROR,
    });
  });
});
