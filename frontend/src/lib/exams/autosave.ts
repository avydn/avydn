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

/** Persists answers and resolves with the server-side save timestamp. */
export type AutosaveSaveResult = { answersSavedAt: string };

export type ExamAutosaveOptions = {
  /** Sends the latest answers to the server. */
  save: () => Promise<AutosaveSaveResult>;
  /**
   * True while an edit has not reached the server. The caller clears it from
   * `onSaved` only when the settled request carried the latest revision.
   */
  hasPendingAnswers: () => boolean;
  /** Edit counter sampled right before each request starts. */
  currentRevision: () => number;
  onSaving?: () => void;
  /** `savedRevision` is the revision that the settled request carried. */
  onSaved?: (result: AutosaveSaveResult & { savedRevision: number }) => void;
  onError?: (error: unknown) => void;
};

export type ExamAutosave = {
  /** Saves until no edit is pending; concurrent calls share one run. */
  flush: () => Promise<void>;
};

/**
 * Exam answer autosave loop (#195).
 *
 * A settled request never clears "pending" on its own: `onSaved` receives the
 * revision that actually reached the server, so the caller keeps newer answers
 * pending when an edit landed meanwhile. The loop then runs the follow-up save
 * immediately instead of waiting for another debounce tick, and the caller's
 * timestamp advances with the second response. A failed save stops the loop so
 * a broken network does not spin, and the answers stay pending for the retry.
 */
export function createExamAutosave(options: ExamAutosaveOptions): ExamAutosave {
  let inFlight: Promise<void> | null = null;

  async function run(): Promise<void> {
    while (options.hasPendingAnswers()) {
      const savedRevision = options.currentRevision();
      options.onSaving?.();
      try {
        const result = await options.save();
        options.onSaved?.({ ...result, savedRevision });
      } catch (error) {
        options.onError?.(error);
        return;
      }
    }
  }

  return {
    flush() {
      if (!inFlight) {
        inFlight = run().finally(() => {
          inFlight = null;
        });
      }
      return inFlight;
    },
  };
}
