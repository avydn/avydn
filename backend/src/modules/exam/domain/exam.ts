import { isSubjectId } from '../../ai-tutor/domain/subjects';
import { ExamDomainError } from './exam.errors';
import {
  assertGrade,
  isQuestionDifficulty,
  isQuestionType,
  type QuestionBankRecord,
  type QuestionDifficulty,
  type QuestionType,
} from './question';

export const EXAM_STATUSES = ['draft', 'ready', 'archived'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const TITLE_MAX = 160;
export const TOPIC_MAX = 120;
export const EXAM_QUESTIONS_MIN = 1;
export const EXAM_QUESTIONS_MAX = 50;
export const EXAM_DURATION_MIN = 5;
export const EXAM_DURATION_MAX = 300;

export const EXAM_ACCESSES = ['owner', 'cohort', 'public'] as const;
export type ExamAccess = (typeof EXAM_ACCESSES)[number];

export function isExamAccess(value: string): value is ExamAccess {
  return (EXAM_ACCESSES as readonly string[]).includes(value);
}

/** Null/undefined means untimed. Persisted as an integer number of minutes. */
export function normalizeExamDuration(
  value: number | null | undefined,
): number | null {
  if (value == null) return null;
  if (
    !Number.isInteger(value) ||
    value < EXAM_DURATION_MIN ||
    value > EXAM_DURATION_MAX
  ) {
    throw new ExamDomainError(
      'VALIDATION',
      `مدت آزمون باید بین ${EXAM_DURATION_MIN} تا ${EXAM_DURATION_MAX} دقیقه باشد.`,
    );
  }
  return value;
}

function normalizeAccess(value: string | undefined): ExamAccess {
  if (value == null) return 'owner';
  if (!isExamAccess(value)) {
    throw new ExamDomainError('VALIDATION', 'سطح دسترسی آزمون معتبر نیست.');
  }
  return value;
}

export type ExamQuestionLink = {
  id: string;
  questionId: string;
  sortOrder: number;
  points: number;
  question: QuestionBankRecord;
};

export type ExamRecord = {
  id: string;
  creatorUserId: string;
  ownerStudentId: string | null;
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  status: ExamStatus;
  questionCount: number;
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
  questions?: ExamQuestionLink[];
};

export type CreateExamInput = {
  title: string;
  grade: number;
  subject: string;
  topic?: string | null;
  difficulty?: QuestionDifficulty | null;
  questionIds: string[];
  includeAnswerKey?: boolean;
  access?: ExamAccess;
  durationMinutes?: number | null;
  studentId?: string;
};

export type GenerateExamInput = {
  title: string;
  grade: number;
  subject: string;
  topic?: string | null;
  difficulty?: QuestionDifficulty | null;
  types?: QuestionType[];
  count: number;
  includeAnswerKey?: boolean;
  access?: ExamAccess;
  durationMinutes?: number | null;
  studentId?: string;
};

export type UpdateExamInput = {
  title?: string;
  status?: ExamStatus;
  includeAnswerKey?: boolean;
};

export function isExamStatus(value: string): value is ExamStatus {
  return (EXAM_STATUSES as readonly string[]).includes(value);
}

export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ');
}

export function normalizeTopic(
  topic: string | null | undefined,
): string | null {
  if (topic == null) return null;
  const trimmed = topic.trim().replace(/\s+/g, ' ');
  return trimmed.length === 0 ? null : trimmed;
}

export function validateCreateExam(input: CreateExamInput): {
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  questionIds: string[];
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
} {
  const title = normalizeTitle(input.title);
  if (title.length < 2 || title.length > TITLE_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `عنوان آزمون باید بین ۲ تا ${TITLE_MAX} نویسه باشد.`,
    );
  }

  assertGrade(input.grade);

  if (!isSubjectId(input.subject)) {
    throw new ExamDomainError('VALIDATION', 'درس معتبر نیست.');
  }

  const topic = normalizeTopic(input.topic);
  if (topic && topic.length > TOPIC_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `مبحث نباید بیش از ${TOPIC_MAX} نویسه باشد.`,
    );
  }

  let difficulty: QuestionDifficulty | null = null;
  if (input.difficulty != null) {
    if (!isQuestionDifficulty(input.difficulty)) {
      throw new ExamDomainError('VALIDATION', 'سطح دشواری معتبر نیست.');
    }
    difficulty = input.difficulty;
  }

  const questionIds = uniqueIds(input.questionIds);
  if (
    questionIds.length < EXAM_QUESTIONS_MIN ||
    questionIds.length > EXAM_QUESTIONS_MAX
  ) {
    throw new ExamDomainError(
      'VALIDATION',
      `تعداد سوالات باید بین ${EXAM_QUESTIONS_MIN} تا ${EXAM_QUESTIONS_MAX} باشد.`,
    );
  }

  return {
    title,
    grade: input.grade,
    subject: input.subject,
    topic,
    difficulty,
    questionIds,
    includeAnswerKey: Boolean(input.includeAnswerKey),
    access: normalizeAccess(input.access),
    durationMinutes: normalizeExamDuration(input.durationMinutes),
  };
}

export function validateGenerateExam(input: GenerateExamInput): {
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  types: QuestionType[] | undefined;
  count: number;
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
} {
  const title = normalizeTitle(input.title);
  if (title.length < 2 || title.length > TITLE_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `عنوان آزمون باید بین ۲ تا ${TITLE_MAX} نویسه باشد.`,
    );
  }

  assertGrade(input.grade);

  if (!isSubjectId(input.subject)) {
    throw new ExamDomainError('VALIDATION', 'درس معتبر نیست.');
  }

  const topic = normalizeTopic(input.topic);
  if (topic && topic.length > TOPIC_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `مبحث نباید بیش از ${TOPIC_MAX} نویسه باشد.`,
    );
  }

  let difficulty: QuestionDifficulty | null = null;
  if (input.difficulty != null) {
    if (!isQuestionDifficulty(input.difficulty)) {
      throw new ExamDomainError('VALIDATION', 'سطح دشواری معتبر نیست.');
    }
    difficulty = input.difficulty;
  }

  if (
    !Number.isInteger(input.count) ||
    input.count < EXAM_QUESTIONS_MIN ||
    input.count > EXAM_QUESTIONS_MAX
  ) {
    throw new ExamDomainError(
      'VALIDATION',
      `تعداد سوالات باید بین ${EXAM_QUESTIONS_MIN} تا ${EXAM_QUESTIONS_MAX} باشد.`,
    );
  }

  let types: QuestionType[] | undefined;
  if (input.types != null) {
    if (!Array.isArray(input.types) || input.types.length === 0) {
      throw new ExamDomainError('VALIDATION', 'حداقل یک نوع سوال لازم است.');
    }
    types = [];
    for (const type of input.types) {
      if (!isQuestionType(type)) {
        throw new ExamDomainError('VALIDATION', 'نوع سوال معتبر نیست.');
      }
      if (!types.includes(type)) types.push(type);
    }
  }

  return {
    title,
    grade: input.grade,
    subject: input.subject,
    topic,
    difficulty,
    types,
    count: input.count,
    includeAnswerKey: Boolean(input.includeAnswerKey),
    access: normalizeAccess(input.access),
    durationMinutes: normalizeExamDuration(input.durationMinutes),
  };
}

export function validateUpdateExam(input: UpdateExamInput): UpdateExamInput {
  const next: UpdateExamInput = {};
  if (input.title !== undefined) {
    const title = normalizeTitle(input.title);
    if (title.length < 2 || title.length > TITLE_MAX) {
      throw new ExamDomainError(
        'VALIDATION',
        `عنوان آزمون باید بین ۲ تا ${TITLE_MAX} نویسه باشد.`,
      );
    }
    next.title = title;
  }
  if (input.status !== undefined) {
    if (!isExamStatus(input.status)) {
      throw new ExamDomainError('VALIDATION', 'وضعیت آزمون معتبر نیست.');
    }
    next.status = input.status;
  }
  if (input.includeAnswerKey !== undefined) {
    next.includeAnswerKey = Boolean(input.includeAnswerKey);
  }
  if (Object.keys(next).length === 0) {
    throw new ExamDomainError('VALIDATION', 'هیچ فیلدی برای به‌روزرسانی نیست.');
  }
  return next;
}

function uniqueIds(ids: string[]): string[] {
  if (!Array.isArray(ids)) {
    throw new ExamDomainError('VALIDATION', 'لیست سوالات معتبر نیست.');
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new ExamDomainError('VALIDATION', 'شناسه سوال معتبر نیست.');
    }
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
