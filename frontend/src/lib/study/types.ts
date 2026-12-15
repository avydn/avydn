/** Contract mirrors backend/src/modules/workspace/{domain/study-session.ts, dto/study.dto.ts}. */

export const STUDY_API_SOURCES = ["manual", "timer", "pomodoro"] as const;
export const STUDY_SOURCES = [...STUDY_API_SOURCES, "task"] as const;
export type StudyApiSource = (typeof STUDY_API_SOURCES)[number];
export type StudySource = (typeof STUDY_SOURCES)[number];

export const STUDY_RANGES = ["week", "month"] as const;
export type StudyRange = (typeof STUDY_RANGES)[number];

export type StudySession = {
  id: string;
  studentId: string;
  subject: string;
  topic: string | null;
  taskId: string | null;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  focusScore: number | null;
  source: StudySource;
  note: string | null;
  createdAt: string;
};

export type CreateStudySessionInput = {
  subject: string;
  topic?: string | null;
  taskId?: string | null;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes?: number | null;
  focusScore?: number | null;
  source?: StudyApiSource;
  note?: string | null;
};

export type UpdateStudySessionInput = Partial<CreateStudySessionInput>;

export type StudySessionMutation = {
  session: StudySession;
  overlapWarning: boolean;
};

export type StudySessionList = {
  items: StudySession[];
  page: number;
  pageSize: number;
  total: number;
  totalMinutes: number;
  from: string;
  to: string;
};

export type StudyStats = {
  range: StudyRange;
  from: string;
  to: string;
  totalMinutes: number;
  todayMinutes: number;
  targetMinutes: number | null;
  streakDays: number;
  daily: { date: string; minutes: number }[];
  bySubject: { subject: string; minutes: number; share: number }[];
  byWeekday: { weekday: number; minutes: number }[];
};

export type StudyListQuery = {
  from?: string;
  to?: string;
  subject?: string;
  page?: number;
  pageSize?: number;
};

export const SOURCE_LABELS: Record<StudySource, string> = {
  manual: "دستی",
  timer: "زمانسنج",
  pomodoro: "پومودورو",
  task: "تسک",
};

export const FOCUS_LABELS: Record<number, string> = {
  1: "بسیار کم",
  2: "کم",
  3: "متوسط",
  4: "خوب",
  5: "عالی",
};

export class StudyError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "StudyError";
    this.code = code;
  }
}
