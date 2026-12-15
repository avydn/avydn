import type { AcademicTrack, EducationCycle, Grade, GradeInfo, TrackInfo } from "./types";

export const GRADES: GradeInfo[] = [
  {
    value: 1,
    label: "پایه اول",
    shortLabel: "اول",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 2,
    label: "پایه دوم",
    shortLabel: "دوم",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 3,
    label: "پایه سوم",
    shortLabel: "سوم",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 4,
    label: "پایه چهارم",
    shortLabel: "چهارم",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 5,
    label: "پایه پنجم",
    shortLabel: "پنجم",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 6,
    label: "پایه ششم",
    shortLabel: "ششم",
    cycle: "elementary",
    cycleLabel: "دوره ابتدایی",
  },
  {
    value: 7,
    label: "پایه هفتم",
    shortLabel: "هفتم",
    cycle: "lower-secondary",
    cycleLabel: "متوسطه اول",
  },
  {
    value: 8,
    label: "پایه هشتم",
    shortLabel: "هشتم",
    cycle: "lower-secondary",
    cycleLabel: "متوسطه اول",
  },
  {
    value: 9,
    label: "پایه نهم",
    shortLabel: "نهم",
    cycle: "lower-secondary",
    cycleLabel: "متوسطه اول",
  },
  {
    value: 10,
    label: "پایه دهم",
    shortLabel: "دهم",
    cycle: "upper-secondary",
    cycleLabel: "متوسطه دوم",
  },
  {
    value: 11,
    label: "پایه یازدهم",
    shortLabel: "یازدهم",
    cycle: "upper-secondary",
    cycleLabel: "متوسطه دوم",
  },
  {
    value: 12,
    label: "پایه دوازدهم",
    shortLabel: "دوازدهم",
    cycle: "upper-secondary",
    cycleLabel: "متوسطه دوم",
  },
];

export const ACADEMIC_TRACKS: TrackInfo[] = [
  { id: "math-physics", label: "ریاضی فیزیک" },
  { id: "experimental", label: "علوم تجربی" },
  { id: "humanities", label: "علوم انسانی" },
  { id: "islamic", label: "علوم و معارف اسلامی" },
];

/** برچسب پوشش کامل پایه‌ها برای کپی محصول و بازاریابی */
export const GRADE_COVERAGE_LABEL = "پایه‌های اول تا دوازدهم";

export const GRADE_COVERAGE_DETAIL =
  "از اول دبستان تا دوازدهم — ابتدایی، متوسطه اول و متوسطه دوم";

export const CYCLE_ORDER: EducationCycle[] = [
  "elementary",
  "lower-secondary",
  "upper-secondary",
];

export function getGradeInfo(grade: Grade): GradeInfo | undefined {
  return GRADES.find((item) => item.value === grade);
}

export function gradesByCycle(cycle: EducationCycle): GradeInfo[] {
  return GRADES.filter((item) => item.cycle === cycle);
}

export function requiresTrack(grade: Grade): boolean {
  return grade >= 10;
}

export function isValidTrack(track: string | undefined): track is AcademicTrack {
  return ACADEMIC_TRACKS.some((item) => item.id === track);
}
