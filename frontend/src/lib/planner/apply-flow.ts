// Re-entry guard + staged error messages for applying a study plan (#46).
//
// Applying is two-step (save the draft, then build the tasks), and it can be
// re-entered from paths the disabled buttons do not cover (e.g. a repeated
// Enter key event on the focused confirm button). The flow is therefore
// guarded by a mutable ref rather than React state: a second call is a no-op
// until the first settles, and each stage reports its own Persian message so
// the user knows whether the draft was saved before applying failed.

import { PlannerError, type StudyPlan } from "./types";

/** Draft save failed, so nothing was applied. */
export const APPLY_SAVE_FAILED_MESSAGE =
  "ذخیره پیشنویس ناموفق بود. برنامه اعمال نشد.";

/** Draft was saved but building the tasks failed. */
export const APPLY_TASKS_FAILED_MESSAGE =
  "پیشنویس ذخیره شد ولی ساخت تسک‌ها ناموفق بود. دوباره تلاش کنید.";

/** Tasks were built but refreshing the plans list failed afterwards. */
export const APPLY_RELOAD_FAILED_MESSAGE =
  "برنامه اعمال شد ولی به‌روزرسانی فهرست ناموفق بود. دوباره تلاش کنید.";

export type ApplyStage = "save" | "apply" | "reload";

const STAGE_FALLBACK: Record<ApplyStage, string> = {
  save: APPLY_SAVE_FAILED_MESSAGE,
  apply: APPLY_TASKS_FAILED_MESSAGE,
  reload: APPLY_RELOAD_FAILED_MESSAGE,
};

/**
 * Backend (`PlannerError`) messages win; otherwise the stage fallback.
 * Same rule as `messageOf` in PlannerWorkspace.
 */
export function applyErrorMessage(stage: ApplyStage, error: unknown): string {
  if (error instanceof PlannerError) return error.message;
  return STAGE_FALLBACK[stage];
}

/** Shape of the component's `useRef(false)` guard. */
export type ApplyRef = { current: boolean };

export type ApplyFlowOptions = {
  /** Re-entry guard; the component owns it as a ref, tests pass a plain object. */
  applyingRef: ApplyRef;
  saveDraft: () => Promise<void>;
  applyPlan: () => Promise<StudyPlan>;
  reload: () => Promise<void>;
  /** First call only: mark the UI busy and clear the previous error. */
  onStart: () => void;
  /** Applied successfully; update the draft/notice before the reload. */
  onApplied: (plan: StudyPlan) => void;
  onError: (message: string) => void;
  /** First call only, always: release the busy UI and close the dialog. */
  onSettled: () => void;
};

/**
 * Runs the two-step apply at most once at a time.
 *
 * Returns `false` when a run was already in flight: that call is a no-op and
 * fires no callback. Otherwise resolves `true` after the run settled,
 * including when a stage failed.
 */
export async function runApplyFlow(
  options: ApplyFlowOptions,
): Promise<boolean> {
  const { applyingRef } = options;
  if (applyingRef.current) return false;
  applyingRef.current = true;
  options.onStart();
  try {
    try {
      await options.saveDraft();
    } catch (error) {
      options.onError(applyErrorMessage("save", error));
      return true;
    }

    let applied: StudyPlan;
    try {
      applied = await options.applyPlan();
    } catch (error) {
      options.onError(applyErrorMessage("apply", error));
      return true;
    }
    options.onApplied(applied);

    try {
      await options.reload();
    } catch (error) {
      options.onError(applyErrorMessage("reload", error));
    }
    return true;
  } finally {
    applyingRef.current = false;
    options.onSettled();
  }
}
