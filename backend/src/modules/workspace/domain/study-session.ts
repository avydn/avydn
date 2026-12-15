import { isSubjectId } from '../../ai-tutor/domain/subjects';
import { WorkspaceDomainError } from './workspace.errors';

export const STUDY_SOURCES = ['manual', 'timer', 'task', 'pomodoro'] as const;
export type StudySessionSource = (typeof STUDY_SOURCES)[number];

/** Sources a student may send from the API; `task` is server-derived. */
export const STUDY_API_SOURCES = ['manual', 'timer', 'pomodoro'] as const;
export type StudyApiSource = (typeof STUDY_API_SOURCES)[number];

export const DURATION_MINUTES_MIN = 1;
export const DURATION_MINUTES_MAX = 1440;
export const STUDY_TOPIC_MAX = 120;
export const STUDY_NOTE_MAX = 500;
export const FOCUS_SCORE_MIN = 1;
export const FOCUS_SCORE_MAX = 5;
export const SESSION_RANGE_DEFAULT_DAYS = 14;
export const SESSION_RANGE_MAX_DAYS = 62;
export const END_DURATION_TOLERANCE_MINUTES = 1;

export type StudySessionRecord = {
  id: string;
  studentId: string;
  subject: string;
  topic: string | null;
  taskId: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationMinutes: number;
  focusScore: number | null;
  source: StudySessionSource;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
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

export type ValidatedStudySession = {
  subject: string;
  topic: string | null;
  taskId: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationMinutes: number;
  focusScore: number | null;
  source: StudyApiSource;
  note: string | null;
};

export function isStudyApiSource(value: string): value is StudyApiSource {
  return (STUDY_API_SOURCES as readonly string[]).includes(value);
}

function optionalTrimmed(
  value: string | null | undefined,
  max: number,
  label: string,
): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > max) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `${label} حداکثر ${max} نویسه است.`,
    );
  }
  return trimmed;
}

function parseIso(value: string, label: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `${label} باید یک تاریخ ISO معتبر باشد.`,
    );
  }
  return date;
}

function validateFocusScore(
  focusScore: number | null | undefined,
): number | null {
  if (focusScore == null) return null;
  const value = Math.trunc(Number(focusScore));
  if (
    !Number.isFinite(value) ||
    value < FOCUS_SCORE_MIN ||
    value > FOCUS_SCORE_MAX
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `تمرکز باید بین ${FOCUS_SCORE_MIN} تا ${FOCUS_SCORE_MAX} باشد.`,
    );
  }
  return value;
}

/**
 * Validates a create payload (or a merged update payload) and resolves the
 * duration from either `durationMinutes` or `endedAt`. When both are present
 * they must agree within one minute.
 */
export function validateStudySession(
  input: CreateStudySessionInput,
): ValidatedStudySession {
  if (!isSubjectId(input.subject)) {
    throw new WorkspaceDomainError('VALIDATION', 'درس انتخاب‌شده معتبر نیست.');
  }

  const startedAt = parseIso(input.startedAt, 'زمان شروع');
  const endedAt =
    input.endedAt == null || input.endedAt === ''
      ? null
      : parseIso(input.endedAt, 'زمان پایان');

  if (endedAt && endedAt.getTime() <= startedAt.getTime()) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'زمان پایان باید بعد از زمان شروع باشد.',
    );
  }

  const rawDuration =
    input.durationMinutes == null
      ? null
      : Math.trunc(Number(input.durationMinutes));
  const derivedDuration = endedAt
    ? Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000)
    : null;

  if (rawDuration == null && derivedDuration == null) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'مدت مطالعه یا زمان پایان الزامی است.',
    );
  }

  if (
    rawDuration != null &&
    (!Number.isFinite(rawDuration) ||
      rawDuration < DURATION_MINUTES_MIN ||
      rawDuration > DURATION_MINUTES_MAX)
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `مدت مطالعه باید بین ${DURATION_MINUTES_MIN} تا ${DURATION_MINUTES_MAX} دقیقه باشد.`,
    );
  }

  if (
    rawDuration != null &&
    derivedDuration != null &&
    Math.abs(rawDuration - derivedDuration) > END_DURATION_TOLERANCE_MINUTES
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'مدت مطالعه با زمان شروع و پایان هم‌خوانی ندارد.',
    );
  }

  const durationMinutes = rawDuration ?? derivedDuration ?? 0;
  if (
    durationMinutes < DURATION_MINUTES_MIN ||
    durationMinutes > DURATION_MINUTES_MAX
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `مدت مطالعه باید بین ${DURATION_MINUTES_MIN} تا ${DURATION_MINUTES_MAX} دقیقه باشد.`,
    );
  }

  const source = input.source ?? 'manual';
  if (!isStudyApiSource(source)) {
    throw new WorkspaceDomainError('VALIDATION', 'منبع ثبت مطالعه معتبر نیست.');
  }

  return {
    subject: input.subject,
    topic: optionalTrimmed(input.topic, STUDY_TOPIC_MAX, 'موضوع'),
    taskId: input.taskId?.trim() || null,
    startedAt,
    endedAt,
    durationMinutes,
    focusScore: validateFocusScore(input.focusScore),
    source,
    note: optionalTrimmed(input.note, STUDY_NOTE_MAX, 'یادداشت'),
  };
}

export type SessionWindow = { start: number; end: number };

export function sessionWindow(session: {
  startedAt: Date;
  endedAt: Date | null;
  durationMinutes: number;
}): SessionWindow {
  const start = session.startedAt.getTime();
  const naturalEnd = session.endedAt
    ? session.endedAt.getTime()
    : start + session.durationMinutes * 60_000;
  return { start, end: Math.max(naturalEnd, start + 60_000) };
}

/** Overlapping sessions are allowed; the caller surfaces this flag to the UI. */
export function hasOverlap(
  candidate: Parameters<typeof sessionWindow>[0],
  existing: StudySessionRecord[],
  excludeId?: string,
): boolean {
  const window = sessionWindow(candidate);
  return existing.some((session) => {
    if (session.id === excludeId) return false;
    const other = sessionWindow(session);
    return window.start < other.end && other.start < window.end;
  });
}
