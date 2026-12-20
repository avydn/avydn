import { PLAN_STATUS_LABELS } from "@/lib/planner/edit-state";
import type { StudyPlanStatus } from "@/lib/planner/types";

export function PlanStatus({ status }: { status: StudyPlanStatus }) {
  return (
    <span className="rounded-full bg-soft/70 px-2.5 py-1 text-[11px] font-extrabold text-primary-deep">
      {PLAN_STATUS_LABELS[status]}
    </span>
  );
}
