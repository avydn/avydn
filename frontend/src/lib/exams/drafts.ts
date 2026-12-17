import type { AttemptAnswerDraft } from "./types";

/**
 * `PATCH /exams/:id/attempts/:attemptId/answers` requires at least one
 * answer (`@ArrayMinSize(1)` on the backend), and submitting an attempt
 * grades blank answers on its own. An empty draft list has nothing to save,
 * so callers must skip the request instead of sending `{ answers: [] }`.
 */
export function shouldSaveDrafts(
  drafts: readonly AttemptAnswerDraft[],
): boolean {
  return drafts.length > 0;
}
