// Editing rules for an opened study plan (#202).
//
// Only a draft can be edited: the «ذخیره تغییرات» and «اعمال و ساخت تسک»
// actions exist for drafts alone. Every other status must render the plan
// read-only, otherwise the editable fields have no save path and edits are
// silently lost.

import type { StudyPlanStatus } from "./types";

/** Chip labels for a plan status, shared by the list and the editor. */
export const PLAN_STATUS_LABELS: Record<StudyPlanStatus, string> = {
  draft: "پیش‌نویس",
  active: "اعمال‌شده",
  archived: "بایگانی",
};

/** Why a non-draft plan cannot be edited. */
export const PLAN_READ_ONLY_MESSAGES: Record<
  Exclude<StudyPlanStatus, "draft">,
  string
> = {
  active: "این برنامه اعمال شده و قابل ویرایش نیست",
  archived: "این برنامه بایگانی شده و قابل ویرایش نیست",
};

export type PlanEditState = {
  /** Fields, add and remove actions are disabled/hidden. */
  readOnly: boolean;
  /** Save/apply actions may be shown. */
  canEdit: boolean;
  /** Persian explanation to show while read-only, otherwise null. */
  message: string | null;
};

export function planEditState(status: StudyPlanStatus): PlanEditState {
  if (status === "draft") {
    return { readOnly: false, canEdit: true, message: null };
  }
  return {
    readOnly: true,
    canEdit: false,
    message: PLAN_READ_ONLY_MESSAGES[status],
  };
}
