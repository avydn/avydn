/** پایه‌های ۱ تا ۱۲ نظام آموزشی رسمی ایران */
export type Grade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type EducationCycle = "elementary" | "lower-secondary" | "upper-secondary";

/** رشته‌های نظری متوسطه دوم */
export type AcademicTrack =
  | "math-physics"
  | "experimental"
  | "humanities"
  | "islamic";

export type SubjectId =
  | "persian"
  | "writing"
  | "math"
  | "science"
  | "quran"
  | "heavenly-gifts"
  | "religion"
  | "social-studies"
  | "art"
  | "life-skills"
  | "physical-education"
  | "thinking"
  | "work-technology"
  | "arabic"
  | "english"
  | "defense"
  | "physics"
  | "chemistry"
  | "biology"
  | "geology"
  | "history"
  | "geography"
  | "sociology"
  | "philosophy"
  | "logic"
  | "economics"
  | "psychology"
  | "literary-sciences"
  | "human-geography"
  | "contemporary-history"
  | "social-identity"
  | "discrete-math"
  | "geometry"
  | "calculus"
  | "statistics"
  | "islamic-history"
  | "arabic-specialized"
  | "jurisprudence"
  | "ethics";

export type Textbook = {
  id: string;
  title: string;
  subjectId: SubjectId;
  grade: Grade;
  /** اگر خالی باشد برای همه رشته‌های آن پایه معتبر است */
  tracks?: AcademicTrack[];
  publisher: "سازمان پژوهش و برنامه‌ریزی آموزشی";
};

export type GradeInfo = {
  value: Grade;
  label: string;
  shortLabel: string;
  cycle: EducationCycle;
  cycleLabel: string;
};

export type SubjectInfo = {
  id: SubjectId;
  label: string;
};

export type TrackInfo = {
  id: AcademicTrack;
  label: string;
};
