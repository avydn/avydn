import type { AcademicTrack, Grade, SubjectId, Textbook } from "./types";

const PUBLISHER = "سازمان پژوهش و برنامه‌ریزی آموزشی" as const;

function book(
  id: string,
  title: string,
  subjectId: SubjectId,
  grade: Grade,
  tracks?: AcademicTrack[],
): Textbook {
  return {
    id,
    title,
    subjectId,
    grade,
    tracks,
    publisher: PUBLISHER,
  };
}

/** کتب درسی رسمی وزارت آموزش و پرورش (چاپ سازمان پژوهش) */
export const TEXTBOOKS: Textbook[] = [
  // ——— ابتدایی: پایه اول ———
  book("g1-persian", "فارسی اول دبستان", "persian", 1),
  book("g1-math", "ریاضی اول دبستان", "math", 1),
  book("g1-science", "علوم تجربی اول دبستان", "science", 1),
  book("g1-quran", "قرآن اول دبستان", "quran", 1),
  book("g1-heavenly", "هدیه‌های آسمان اول دبستان", "heavenly-gifts", 1),
  book("g1-art", "هنر اول دبستان", "art", 1),

  // ——— پایه دوم ———
  book("g2-persian", "فارسی دوم دبستان", "persian", 2),
  book("g2-writing", "نگارش دوم دبستان", "writing", 2),
  book("g2-math", "ریاضی دوم دبستان", "math", 2),
  book("g2-science", "علوم تجربی دوم دبستان", "science", 2),
  book("g2-quran", "قرآن دوم دبستان", "quran", 2),
  book("g2-heavenly", "هدیه‌های آسمان دوم دبستان", "heavenly-gifts", 2),
  book("g2-art", "هنر دوم دبستان", "art", 2),

  // ——— پایه سوم ———
  book("g3-persian", "فارسی سوم دبستان", "persian", 3),
  book("g3-writing", "نگارش سوم دبستان", "writing", 3),
  book("g3-math", "ریاضی سوم دبستان", "math", 3),
  book("g3-science", "علوم تجربی سوم دبستان", "science", 3),
  book("g3-quran", "قرآن سوم دبستان", "quran", 3),
  book("g3-heavenly", "هدیه‌های آسمان سوم دبستان", "heavenly-gifts", 3),
  book("g3-social", "مطالعات اجتماعی سوم دبستان", "social-studies", 3),
  book("g3-art", "هنر سوم دبستان", "art", 3),

  // ——— پایه چهارم ———
  book("g4-persian", "فارسی چهارم دبستان", "persian", 4),
  book("g4-writing", "نگارش چهارم دبستان", "writing", 4),
  book("g4-math", "ریاضی چهارم دبستان", "math", 4),
  book("g4-science", "علوم تجربی چهارم دبستان", "science", 4),
  book("g4-quran", "قرآن چهارم دبستان", "quran", 4),
  book("g4-heavenly", "هدیه‌های آسمان چهارم دبستان", "heavenly-gifts", 4),
  book("g4-social", "مطالعات اجتماعی چهارم دبستان", "social-studies", 4),
  book("g4-art", "هنر چهارم دبستان", "art", 4),

  // ——— پایه پنجم ———
  book("g5-persian", "فارسی پنجم دبستان", "persian", 5),
  book("g5-writing", "نگارش پنجم دبستان", "writing", 5),
  book("g5-math", "ریاضی پنجم دبستان", "math", 5),
  book("g5-science", "علوم تجربی پنجم دبستان", "science", 5),
  book("g5-quran", "قرآن پنجم دبستان", "quran", 5),
  book("g5-heavenly", "هدیه‌های آسمان پنجم دبستان", "heavenly-gifts", 5),
  book("g5-social", "مطالعات اجتماعی پنجم دبستان", "social-studies", 5),
  book("g5-art", "هنر پنجم دبستان", "art", 5),
  book("g5-thinking", "تفکر و پژوهش پنجم دبستان", "thinking", 5),

  // ——— پایه ششم ———
  book("g6-persian", "فارسی ششم دبستان", "persian", 6),
  book("g6-writing", "نگارش ششم دبستان", "writing", 6),
  book("g6-math", "ریاضی ششم دبستان", "math", 6),
  book("g6-science", "علوم تجربی ششم دبستان", "science", 6),
  book("g6-quran", "قرآن ششم دبستان", "quran", 6),
  book("g6-heavenly", "هدیه‌های آسمان ششم دبستان", "heavenly-gifts", 6),
  book("g6-social", "مطالعات اجتماعی ششم دبستان", "social-studies", 6),
  book("g6-art", "هنر ششم دبستان", "art", 6),
  book("g6-thinking", "تفکر و پژوهش ششم دبستان", "thinking", 6),
  book("g6-work", "کار و فناوری ششم دبستان", "work-technology", 6),

  // ——— متوسطه اول: پایه هفتم ———
  book("g7-persian", "فارسی هفتم", "persian", 7),
  book("g7-writing", "نگارش هفتم", "writing", 7),
  book("g7-math", "ریاضی هفتم", "math", 7),
  book("g7-science", "علوم تجربی هفتم", "science", 7),
  book("g7-quran", "قرآن هفتم", "quran", 7),
  book("g7-religion", "پیام‌های آسمان هفتم", "religion", 7),
  book("g7-social", "مطالعات اجتماعی هفتم", "social-studies", 7),
  book("g7-arabic", "عربی هفتم", "arabic", 7),
  book("g7-english", "انگلیسی هفتم", "english", 7),
  book("g7-art", "فرهنگ و هنر هفتم", "art", 7),
  book("g7-work", "کار و فناوری هفتم", "work-technology", 7),
  book("g7-thinking", "تفکر و سبک زندگی هفتم", "thinking", 7),
  book("g7-pe", "تربیت بدنی هفتم", "physical-education", 7),

  // ——— پایه هشتم ———
  book("g8-persian", "فارسی هشتم", "persian", 8),
  book("g8-writing", "نگارش هشتم", "writing", 8),
  book("g8-math", "ریاضی هشتم", "math", 8),
  book("g8-science", "علوم تجربی هشتم", "science", 8),
  book("g8-quran", "قرآن هشتم", "quran", 8),
  book("g8-religion", "پیام‌های آسمان هشتم", "religion", 8),
  book("g8-social", "مطالعات اجتماعی هشتم", "social-studies", 8),
  book("g8-arabic", "عربی هشتم", "arabic", 8),
  book("g8-english", "انگلیسی هشتم", "english", 8),
  book("g8-art", "فرهنگ و هنر هشتم", "art", 8),
  book("g8-work", "کار و فناوری هشتم", "work-technology", 8),
  book("g8-thinking", "تفکر و سبک زندگی هشتم", "thinking", 8),
  book("g8-pe", "تربیت بدنی هشتم", "physical-education", 8),

  // ——— پایه نهم ———
  book("g9-persian", "فارسی نهم", "persian", 9),
  book("g9-writing", "نگارش نهم", "writing", 9),
  book("g9-math", "ریاضی نهم", "math", 9),
  book("g9-science", "علوم تجربی نهم", "science", 9),
  book("g9-quran", "قرآن نهم", "quran", 9),
  book("g9-religion", "پیام‌های آسمان نهم", "religion", 9),
  book("g9-social", "مطالعات اجتماعی نهم", "social-studies", 9),
  book("g9-arabic", "عربی نهم", "arabic", 9),
  book("g9-english", "انگلیسی نهم", "english", 9),
  book("g9-art", "فرهنگ و هنر نهم", "art", 9),
  book("g9-work", "کار و فناوری نهم", "work-technology", 9),
  book("g9-thinking", "تفکر و سبک زندگی نهم", "thinking", 9),
  book("g9-defense", "آمادگی دفاعی نهم", "defense", 9),
  book("g9-pe", "تربیت بدنی نهم", "physical-education", 9),

  // ——— متوسطه دوم: دروس عمومی مشترک ———
  ...generalUpperSecondary(),

  // ——— رشته ریاضی فیزیک ———
  ...mathPhysicsBooks(),

  // ——— رشته علوم تجربی ———
  ...experimentalBooks(),

  // ——— رشته علوم انسانی ———
  ...humanitiesBooks(),

  // ——— رشته علوم و معارف اسلامی ———
  ...islamicBooks(),
];

function generalUpperSecondary(): Textbook[] {
  const grades: Grade[] = [10, 11, 12];
  const items: Textbook[] = [];

  for (const grade of grades) {
    const label = gradeLabel(grade);
    items.push(
      book(`g${grade}-persian`, `فارسی ${label}`, "persian", grade),
      book(`g${grade}-writing`, `نگارش ${label}`, "writing", grade),
      book(`g${grade}-religion`, `دین و زندگی ${label}`, "religion", grade),
      book(`g${grade}-arabic`, `عربی زبان قرآن ${label}`, "arabic", grade),
      book(`g${grade}-english`, `انگلیسی ${label}`, "english", grade),
      book(`g${grade}-pe`, `تربیت بدنی ${label}`, "physical-education", grade),
    );
  }

  items.push(
    book("g10-social-identity", "هویت اجتماعی دهم", "social-identity", 10),
    book("g11-history-contemporary", "تاریخ معاصر ایران یازدهم", "contemporary-history", 11),
    book("g12-health", "سلامت و بهداشت دوازدهم", "life-skills", 12),
  );

  return items;
}

function mathPhysicsBooks(): Textbook[] {
  const t: AcademicTrack[] = ["math-physics"];
  return [
    book("g10-mp-math", "ریاضی ۱ (دهم — ریاضی فیزیک)", "math", 10, t),
    book("g10-mp-geometry", "هندسه ۱ (دهم — ریاضی فیزیک)", "geometry", 10, t),
    book("g10-mp-physics", "فیزیک ۱ (دهم — ریاضی فیزیک)", "physics", 10, t),
    book("g10-mp-chemistry", "شیمی ۱ (دهم — ریاضی فیزیک)", "chemistry", 10, t),

    book("g11-mp-calculus", "حسابان ۱ (یازدهم — ریاضی فیزیک)", "calculus", 11, t),
    book("g11-mp-geometry", "هندسه ۲ (یازدهم — ریاضی فیزیک)", "geometry", 11, t),
    book("g11-mp-statistics", "آمار و احتمال (یازدهم — ریاضی فیزیک)", "statistics", 11, t),
    book("g11-mp-physics", "فیزیک ۲ (یازدهم — ریاضی فیزیک)", "physics", 11, t),
    book("g11-mp-chemistry", "شیمی ۲ (یازدهم — ریاضی فیزیک)", "chemistry", 11, t),

    book("g12-mp-calculus", "حسابان ۲ (دوازدهم — ریاضی فیزیک)", "calculus", 12, t),
    book("g12-mp-geometry", "هندسه ۳ (دوازدهم — ریاضی فیزیک)", "geometry", 12, t),
    book("g12-mp-discrete", "ریاضیات گسسته (دوازدهم — ریاضی فیزیک)", "discrete-math", 12, t),
    book("g12-mp-physics", "فیزیک ۳ (دوازدهم — ریاضی فیزیک)", "physics", 12, t),
    book("g12-mp-chemistry", "شیمی ۳ (دوازدهم — ریاضی فیزیک)", "chemistry", 12, t),
  ];
}

function experimentalBooks(): Textbook[] {
  const t: AcademicTrack[] = ["experimental"];
  return [
    book("g10-ex-math", "ریاضی ۱ (دهم — علوم تجربی)", "math", 10, t),
    book("g10-ex-physics", "فیزیک ۱ (دهم — علوم تجربی)", "physics", 10, t),
    book("g10-ex-chemistry", "شیمی ۱ (دهم — علوم تجربی)", "chemistry", 10, t),
    book("g10-ex-biology", "زیست‌شناسی ۱ (دهم — علوم تجربی)", "biology", 10, t),

    book("g11-ex-math", "ریاضی ۲ (یازدهم — علوم تجربی)", "math", 11, t),
    book("g11-ex-physics", "فیزیک ۲ (یازدهم — علوم تجربی)", "physics", 11, t),
    book("g11-ex-chemistry", "شیمی ۲ (یازدهم — علوم تجربی)", "chemistry", 11, t),
    book("g11-ex-biology", "زیست‌شناسی ۲ (یازدهم — علوم تجربی)", "biology", 11, t),
    book("g11-ex-geology", "زمین‌شناسی (یازدهم — علوم تجربی)", "geology", 11, t),

    book("g12-ex-math", "ریاضی ۳ (دوازدهم — علوم تجربی)", "math", 12, t),
    book("g12-ex-physics", "فیزیک ۳ (دوازدهم — علوم تجربی)", "physics", 12, t),
    book("g12-ex-chemistry", "شیمی ۳ (دوازدهم — علوم تجربی)", "chemistry", 12, t),
    book("g12-ex-biology", "زیست‌شناسی ۳ (دوازدهم — علوم تجربی)", "biology", 12, t),
  ];
}

function humanitiesBooks(): Textbook[] {
  const t: AcademicTrack[] = ["humanities"];
  return [
    book("g10-hu-math", "ریاضی و آمار ۱ (دهم — علوم انسانی)", "math", 10, t),
    book("g10-hu-literary", "علوم و فنون ادبی ۱ (دهم — علوم انسانی)", "literary-sciences", 10, t),
    book("g10-hu-history", "تاریخ ۱ (دهم — علوم انسانی)", "history", 10, t),
    book("g10-hu-geography", "جغرافیای ایران (دهم — علوم انسانی)", "geography", 10, t),
    book("g10-hu-sociology", "جامعه‌شناسی ۱ (دهم — علوم انسانی)", "sociology", 10, t),
    book("g10-hu-logic", "منطق (دهم — علوم انسانی)", "logic", 10, t),
    book("g10-hu-economics", "اقتصاد (دهم — علوم انسانی)", "economics", 10, t),

    book("g11-hu-math", "ریاضی و آمار ۲ (یازدهم — علوم انسانی)", "math", 11, t),
    book("g11-hu-literary", "علوم و فنون ادبی ۲ (یازدهم — علوم انسانی)", "literary-sciences", 11, t),
    book("g11-hu-history", "تاریخ ۲ (یازدهم — علوم انسانی)", "history", 11, t),
    book("g11-hu-geography", "جغرافیا ۲ (یازدهم — علوم انسانی)", "geography", 11, t),
    book("g11-hu-sociology", "جامعه‌شناسی ۲ (یازدهم — علوم انسانی)", "sociology", 11, t),
    book("g11-hu-philosophy", "فلسفه ۱ (یازدهم — علوم انسانی)", "philosophy", 11, t),
    book("g11-hu-psychology", "روان‌شناسی (یازدهم — علوم انسانی)", "psychology", 11, t),

    book("g12-hu-math", "ریاضی و آمار ۳ (دوازدهم — علوم انسانی)", "math", 12, t),
    book("g12-hu-literary", "علوم و فنون ادبی ۳ (دوازدهم — علوم انسانی)", "literary-sciences", 12, t),
    book("g12-hu-history", "تاریخ ۳ (دوازدهم — علوم انسانی)", "history", 12, t),
    book("g12-hu-geography", "جغرافیا ۳ (دوازدهم — علوم انسانی)", "geography", 12, t),
    book("g12-hu-sociology", "جامعه‌شناسی ۳ (دوازدهم — علوم انسانی)", "sociology", 12, t),
    book("g12-hu-philosophy", "فلسفه ۲ (دوازدهم — علوم انسانی)", "philosophy", 12, t),
  ];
}

function islamicBooks(): Textbook[] {
  const t: AcademicTrack[] = ["islamic"];
  return [
    book("g10-is-arabic", "عربی تخصصی ۱ (دهم — معارف)", "arabic-specialized", 10, t),
    book("g10-is-history", "تاریخ اسلام ۱ (دهم — معارف)", "islamic-history", 10, t),
    book("g10-is-jurisprudence", "اصول عقاید ۱ (دهم — معارف)", "jurisprudence", 10, t),
    book("g10-is-ethics", "اخلاق اسلامی ۱ (دهم — معارف)", "ethics", 10, t),
    book("g10-is-math", "ریاضی و آمار ۱ (دهم — معارف)", "math", 10, t),
    book("g10-is-literary", "علوم و فنون ادبی ۱ (دهم — معارف)", "literary-sciences", 10, t),

    book("g11-is-arabic", "عربی تخصصی ۲ (یازدهم — معارف)", "arabic-specialized", 11, t),
    book("g11-is-history", "تاریخ اسلام ۲ (یازدهم — معارف)", "islamic-history", 11, t),
    book("g11-is-jurisprudence", "اصول عقاید ۲ (یازدهم — معارف)", "jurisprudence", 11, t),
    book("g11-is-ethics", "اخلاق اسلامی ۲ (یازدهم — معارف)", "ethics", 11, t),
    book("g11-is-math", "ریاضی و آمار ۲ (یازدهم — معارف)", "math", 11, t),
    book("g11-is-literary", "علوم و فنون ادبی ۲ (یازدهم — معارف)", "literary-sciences", 11, t),
    book("g11-is-philosophy", "فلسفه ۱ (یازدهم — معارف)", "philosophy", 11, t),
    book("g11-is-logic", "منطق (یازدهم — معارف)", "logic", 11, t),

    book("g12-is-arabic", "عربی تخصصی ۳ (دوازدهم — معارف)", "arabic-specialized", 12, t),
    book("g12-is-history", "تاریخ اسلام ۳ (دوازدهم — معارف)", "islamic-history", 12, t),
    book("g12-is-jurisprudence", "اصول عقاید ۳ (دوازدهم — معارف)", "jurisprudence", 12, t),
    book("g12-is-ethics", "اخلاق اسلامی ۳ (دوازدهم — معارف)", "ethics", 12, t),
    book("g12-is-math", "ریاضی و آمار ۳ (دوازدهم — معارف)", "math", 12, t),
    book("g12-is-literary", "علوم و فنون ادبی ۳ (دوازدهم — معارف)", "literary-sciences", 12, t),
    book("g12-is-philosophy", "فلسفه ۲ (دوازدهم — معارف)", "philosophy", 12, t),
  ];
}

function gradeLabel(grade: Grade): string {
  const labels: Record<Grade, string> = {
    1: "اول",
    2: "دوم",
    3: "سوم",
    4: "چهارم",
    5: "پنجم",
    6: "ششم",
    7: "هفتم",
    8: "هشتم",
    9: "نهم",
    10: "دهم",
    11: "یازدهم",
    12: "دوازدهم",
  };
  return labels[grade];
}

export function getTextbooksForGrade(
  grade: Grade,
  track?: AcademicTrack,
): Textbook[] {
  return TEXTBOOKS.filter((item) => {
    if (item.grade !== grade) return false;
    if (!item.tracks || item.tracks.length === 0) return true;
    if (!track) return true;
    return item.tracks.includes(track);
  });
}

export function getSubjectsForGrade(
  grade: Grade,
  track?: AcademicTrack,
): SubjectId[] {
  const ids = new Set<SubjectId>();
  for (const book of getTextbooksForGrade(grade, track)) {
    ids.add(book.subjectId);
  }
  return [...ids];
}

export function getTextbookById(id: string): Textbook | undefined {
  return TEXTBOOKS.find((item) => item.id === id);
}
