import type { QuestionChoice } from "./types";

/** Field-level copy for a correct answer whose choice text is blank (#251). */
export const BLANK_CORRECT_CHOICE_ERROR = "متن گزینهٔ پاسخ صحیح را وارد کنید";

export type MultipleChoiceSelection =
  | { ok: true; choices: QuestionChoice[]; correctKey: string }
  | { ok: false; error: string };

/**
 * Builds the multiple-choice part of a question payload (#251). Blank choice
 * texts are dropped before sending, so the selected correct key must still be
 * among the filled choices - otherwise the backend rejects the whole question
 * with a generic validation error. Returning the error here gives the editor a
 * field-level message without a request; the backend validation stays the
 * final guard.
 */
export function resolveMultipleChoiceSelection(
  choices: readonly QuestionChoice[],
  correctKey: string,
): MultipleChoiceSelection {
  const filled = choices.filter((choice) => choice.text.trim());
  if (!filled.some((choice) => choice.key === correctKey)) {
    return { ok: false, error: BLANK_CORRECT_CHOICE_ERROR };
  }
  return { ok: true, choices: filled, correctKey };
}
