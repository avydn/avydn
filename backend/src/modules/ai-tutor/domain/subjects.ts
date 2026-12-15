export const SUBJECTS = [
  { id: 'persian', label: 'فارسی' },
  { id: 'writing', label: 'نگارش' },
  { id: 'math', label: 'ریاضی' },
  { id: 'science', label: 'علوم تجربی' },
  { id: 'quran', label: 'قرآن' },
  { id: 'heavenly-gifts', label: 'هدیه‌های آسمان' },
  { id: 'religion', label: 'دین و زندگی / پیام‌های آسمان' },
  { id: 'social-studies', label: 'مطالعات اجتماعی' },
  { id: 'art', label: 'هنر / فرهنگ و هنر' },
  { id: 'life-skills', label: 'مهارت‌های زندگی' },
  { id: 'physical-education', label: 'تربیت بدنی' },
  { id: 'thinking', label: 'تفکر و سبک زندگی' },
  { id: 'work-technology', label: 'کار و فناوری' },
  { id: 'arabic', label: 'عربی' },
  { id: 'english', label: 'انگلیسی' },
  { id: 'defense', label: 'آمادگی دفاعی' },
  { id: 'physics', label: 'فیزیک' },
  { id: 'chemistry', label: 'شیمی' },
  { id: 'biology', label: 'زیست‌شناسی' },
  { id: 'geology', label: 'زمین‌شناسی' },
  { id: 'history', label: 'تاریخ' },
  { id: 'geography', label: 'جغرافیا' },
  { id: 'sociology', label: 'جامعه‌شناسی' },
  { id: 'philosophy', label: 'فلسفه' },
  { id: 'logic', label: 'منطق' },
  { id: 'economics', label: 'اقتصاد' },
  { id: 'psychology', label: 'روان‌شناسی' },
  { id: 'literary-sciences', label: 'علوم و فنون ادبی' },
  { id: 'human-geography', label: 'جغرافیای ایران / استان' },
  { id: 'contemporary-history', label: 'تاریخ معاصر' },
  { id: 'social-identity', label: 'هویت اجتماعی' },
  { id: 'discrete-math', label: 'ریاضیات گسسته' },
  { id: 'geometry', label: 'هندسه' },
  { id: 'calculus', label: 'حسابان' },
  { id: 'statistics', label: 'آمار و احتمال' },
  { id: 'islamic-history', label: 'تاریخ اسلام' },
  { id: 'arabic-specialized', label: 'عربی تخصصی' },
  { id: 'jurisprudence', label: 'اصول عقاید / احکام' },
  { id: 'ethics', label: 'اخلاق اسلامی' },
] as const;

export const SUBJECT_IDS = SUBJECTS.map((item) => item.id);

export type SubjectId = (typeof SUBJECTS)[number]['id'];

export function isSubjectId(value: string): value is SubjectId {
  return SUBJECT_IDS.includes(value as SubjectId);
}

export function subjectLabel(subject: string): string {
  return SUBJECTS.find((item) => item.id === subject)?.label ?? 'درس';
}
