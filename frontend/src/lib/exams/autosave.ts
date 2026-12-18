export type ExamSaveState = "idle" | "saving" | "saved" | "error";

/** Answers edited after the last persisted snapshot are still unsaved. */
export function hasUnsavedAnswers(
  answersVersion: number,
  savedVersion: number,
): boolean {
  return answersVersion > savedVersion;
}

/**
 * Save indicator shown while taking an exam.
 *
 * A settled request may only read "saved" when no newer answer edit is
 * pending: `savedVersion` is the version that actually reached the server and
 * `answersVersion` is bumped by every edit, so a save that overlapped an edit
 * keeps the indicator idle until the follow-up save succeeds. A failed request
 * always reads "error" and stays retryable.
 */
export function saveIndicator(input: {
  saveState: "idle" | "saving" | "error";
  answersVersion: number;
  savedVersion: number;
}): ExamSaveState {
  if (input.saveState !== "idle") return input.saveState;
  if (hasUnsavedAnswers(input.answersVersion, input.savedVersion)) return "idle";
  return input.savedVersion > 0 ? "saved" : "idle";
}
