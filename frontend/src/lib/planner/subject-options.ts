import {
  CYCLE_ORDER,
  SUBJECTS,
  TEXTBOOKS,
  getGradeInfo,
  getSubjectsForGrade,
  type AcademicTrack,
  type EducationCycle,
  type Grade,
  type SubjectId,
} from "@/lib/curriculum";

export type PlannerSubjectOption = {
  id: SubjectId;
  label: string;
};

export type PlannerSubjectSection = {
  key: string;
  label: string;
  subjects: PlannerSubjectOption[];
};

const CYCLE_LABELS: Record<EducationCycle, string> = {
  elementary: "دوره ابتدایی",
  "lower-secondary": "متوسطه اول",
  "upper-secondary": "متوسطه دوم",
};

function toOption(subject: { id: SubjectId; label: string }): PlannerSubjectOption {
  return { id: subject.id, label: subject.label };
}

/**
 * The stage a subject belongs to is derived from the first grade that has a
 * textbook for it, so the grouping can never drift from the curriculum data.
 */
function stageForSubject(subjectId: SubjectId): EducationCycle {
  let firstGrade: Grade | null = null;
  for (const book of TEXTBOOKS) {
    if (book.subjectId !== subjectId) continue;
    if (firstGrade === null || book.grade < firstGrade) firstGrade = book.grade;
  }
  if (firstGrade === null) return "upper-secondary";
  return getGradeInfo(firstGrade)?.cycle ?? "upper-secondary";
}

/**
 * Subject sections for the planner focus picker (#203).
 *
 * With a known grade/track only the subjects taught in that grade are shown.
 * Without a grade every subject is shown, grouped by education stage.
 */
export function plannerSubjectSections(
  grade?: Grade,
  track?: AcademicTrack,
): PlannerSubjectSection[] {
  if (grade) {
    const allowed = new Set<SubjectId>(getSubjectsForGrade(grade, track));
    const subjects = SUBJECTS.filter((subject) => allowed.has(subject.id)).map(toOption);
    if (subjects.length > 0) {
      const info = getGradeInfo(grade);
      return [
        {
          key: `grade-${grade}`,
          label: info ? `درس‌های ${info.label}` : "درس‌های پایه شما",
          subjects,
        },
      ];
    }
  }

  const grouped = new Map<EducationCycle, PlannerSubjectOption[]>();
  for (const subject of SUBJECTS) {
    const cycle = stageForSubject(subject.id);
    grouped.set(cycle, [...(grouped.get(cycle) ?? []), toOption(subject)]);
  }
  return CYCLE_ORDER.filter((cycle) => grouped.has(cycle)).map((cycle) => ({
    key: cycle,
    label: CYCLE_LABELS[cycle],
    subjects: grouped.get(cycle) ?? [],
  }));
}

export function plannerSubjectOptions(
  grade?: Grade,
  track?: AcademicTrack,
): PlannerSubjectOption[] {
  return plannerSubjectSections(grade, track).flatMap((section) => section.subjects);
}

/**
 * Chips for the selected focus subjects, in curriculum order rather than
 * click order, so the summary above the picker is stable. Unknown or stale ids
 * are ignored instead of rendering an empty chip.
 */
export function selectedSubjectChips(
  selectedIds: readonly string[] | undefined,
): PlannerSubjectOption[] {
  const selected = new Set(selectedIds ?? []);
  return SUBJECTS.filter((subject) => selected.has(subject.id)).map(toOption);
}

export function toggleFocusSubject(
  selectedIds: readonly string[] | undefined,
  subjectId: string,
): string[] {
  const current = selectedIds ?? [];
  return current.includes(subjectId)
    ? current.filter((id) => id !== subjectId)
    : [...current, subjectId];
}
