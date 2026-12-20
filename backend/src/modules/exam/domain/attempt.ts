import { ExamDomainError } from './exam.errors';

export const ATTEMPT_STATUSES = ['in_progress', 'submitted', 'graded'] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const EXAM_GRADERS = ['auto', 'llm', 'teacher', 'parent'] as const;
export type ExamGrader = (typeof EXAM_GRADERS)[number];

export const MAX_ANSWERS_PER_SAVE = 100;

export type ExamAnswerRecord = {
  id: string;
  attemptId: string;
  examQuestionId: string;
  selectedKey: string | null;
  essayText: string | null;
  isCorrect: boolean | null;
  awardedPoints: number | null;
  grader: ExamGrader | null;
  gradedAt: Date | null;
  updatedAt: Date;
};

export type ExamAttemptRecord = {
  id: string;
  examId: string;
  studentId: string;
  status: AttemptStatus;
  startedAt: Date;
  submittedAt: Date | null;
  gradedAt: Date | null;
  durationSeconds: number | null;
  score: number | null;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  createdAt: Date;
  updatedAt: Date;
  answers?: ExamAnswerRecord[];
};

export type AnswerDraft = {
  examQuestionId: string;
  selectedKey?: string | null;
  essayText?: string | null;
};

const TRANSITIONS: Record<AttemptStatus, readonly AttemptStatus[]> = {
  in_progress: ['submitted'],
  submitted: ['graded'],
  graded: [],
};

export function canTransitionAttempt(
  from: AttemptStatus,
  to: AttemptStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertValidTransition(
  from: AttemptStatus,
  to: AttemptStatus,
): void {
  if (!canTransitionAttempt(from, to)) {
    throw new ExamDomainError(
      'CONFLICT',
      `وضعیت تلاش آزمون را نمی‌توان از ${from} به ${to} تغییر داد.`,
    );
  }
}

/** One active attempt per (exam, student) — start is the only place this is enforced. */
export function assertNoActiveAttempt(active: ExamAttemptRecord | null): void {
  if (active) {
    throw new ExamDomainError(
      'CONFLICT',
      'یک تلاش ناتمام برای این آزمون وجود دارد.',
    );
  }
}

export function assertAttemptOwner(
  attempt: Pick<ExamAttemptRecord, 'studentId'>,
  studentId: string,
): void {
  if (attempt.studentId !== studentId) {
    throw new ExamDomainError('FORBIDDEN', 'دسترسی به این تلاش مجاز نیست.');
  }
}

export function assertAttemptInProgress(
  attempt: Pick<ExamAttemptRecord, 'status'>,
): void {
  if (attempt.status !== 'in_progress') {
    throw new ExamDomainError(
      'ATTEMPT_SUBMITTED',
      'این تلاش آزمون ارسال شده و قابل ویرایش نیست.',
    );
  }
}

export function assertAnswerCount(answers: AnswerDraft[]): void {
  if (!Array.isArray(answers)) {
    throw new ExamDomainError('VALIDATION', 'لیست پاسخ‌ها معتبر نیست.');
  }
  if (answers.length > MAX_ANSWERS_PER_SAVE) {
    throw new ExamDomainError(
      'VALIDATION',
      `حداکثر ${MAX_ANSWERS_PER_SAVE} پاسخ در هر ذخیره مجاز است.`,
    );
  }
}

/**
 * Extra time granted past the exam duration so an autosave already in flight
 * (or a slow last request) is not rejected at the exact deadline (#226).
 */
export const ATTEMPT_GRACE_SECONDS = 30;

/**
 * Absolute deadline for a timed attempt (#226), or null when the exam has no
 * duration (untimed exams never expire). Persisted durations are validated
 * 5..300 at creation, but bad legacy values are clamped instead of producing
 * a deadline in the past.
 */
export function attemptDeadline(
  startedAt: Date,
  durationMinutes: number | null | undefined,
  graceSeconds = ATTEMPT_GRACE_SECONDS,
): Date | null {
  if (durationMinutes == null) return null;
  const allowedMs =
    Math.max(0, durationMinutes) * 60_000 + Math.max(0, graceSeconds) * 1000;
  return new Date(startedAt.getTime() + allowedMs);
}

/** True only strictly after the deadline; untimed attempts never expire. */
export function isAttemptExpired(
  attempt: Pick<ExamAttemptRecord, 'startedAt'>,
  durationMinutes: number | null | undefined,
  now: Date,
  graceSeconds = ATTEMPT_GRACE_SECONDS,
): boolean {
  const deadline = attemptDeadline(
    attempt.startedAt,
    durationMinutes,
    graceSeconds,
  );
  return deadline != null && now.getTime() > deadline.getTime();
}

/** Whole seconds, never negative, capped at the exam's allowed duration. */
export function attemptDurationSeconds(
  startedAt: Date,
  finishedAt = new Date(),
  durationMinutes: number | null = null,
): number {
  const raw = Math.max(
    0,
    Math.floor((finishedAt.getTime() - startedAt.getTime()) / 1000),
  );
  if (durationMinutes == null) return raw;
  return Math.min(raw, Math.max(0, durationMinutes) * 60);
}

export function isAttemptStatus(value: string): value is AttemptStatus {
  return (ATTEMPT_STATUSES as readonly string[]).includes(value);
}
