import type { StudyPlanStatus } from "@/lib/planner/types";

const LABELS: Record<StudyPlanStatus, string> = {
  draft: "پیشنویس",
  active: "فعال",
  archived: "بایگانی",
};

export function PlanStatus({ status }: { status: StudyPlanStatus }) {
  return (
    <span className="rounded-full bg-soft/70 px-2.5 py-1 text-[11px] font-extrabold text-primary-deep">
      {LABELS[status]}
    </span>
  );
}
