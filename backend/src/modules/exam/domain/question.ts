import { isSubjectId } from '../../ai-tutor/domain/subjects';
import { ExamDomainError } from './exam.errors';

const TOPIC_MAX = 120;

export const QUESTION_TYPES = ['multiple_choice', 'essay'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_DIFFICULTIES = [
  'easy',
  'medium',
  'hard',
  'konkoor',
] as const;
export type QuestionDifficulty = (typeof QUESTION_DIFFICULTIES)[number];

export const QUESTION_VISIBILITIES = ['catalog', 'shared', 'private'] as const;
export type QuestionVisibility = (typeof QUESTION_VISIBILITIES)[number];

export type QuestionChoice = {
  key: string;
  text: string;
};

export type QuestionBankRecord = {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices: QuestionChoice[] | null;
  correctKey: string | null;
  essayRubric: string | null;
  source: string;
  year: number | null;
  isActive: boolean;
  ownerUserId: string | null;
  visibility: QuestionVisibility;
  createdAt: Date;
  updatedAt: Date;
};

export const STEM_MAX = 8000;
export const CHOICE_TEXT_MAX = 500;
export const SOURCE_MAX = 80;
export const RUBRIC_MAX = 4000;
export const CHOICES_MIN = 2;
export const CHOICES_MAX = 6;

export function isQuestionType(value: string): value is QuestionType {
  return (QUESTION_TYPES as readonly string[]).includes(value);
}

export function isQuestionDifficulty(
  value: string,
): value is QuestionDifficulty {
  return (QUESTION_DIFFICULTIES as readonly string[]).includes(value);
}

export function isQuestionVisibility(
  value: string,
): value is QuestionVisibility {
  return (QUESTION_VISIBILITIES as readonly string[]).includes(value);
}

export const DIFFICULTY_LABELS_FA: Record<QuestionDifficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'دشوار',
  konkoor: 'کنکوری',
};

export const TYPE_LABELS_FA: Record<QuestionType, string> = {
  multiple_choice: 'چندگزینه‌ای',
  essay: 'تشریحی',
};

export const VISIBILITY_LABELS_FA: Record<QuestionVisibility, string> = {
  catalog: 'بانک رسمی',
  shared: 'اشتراک با معلمان',
  private: 'فقط خودم',
};

export function assertGrade(grade: number): void {
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) {
    throw new ExamDomainError(
      'VALIDATION',
      'پایه باید عدد صحیح بین ۱ تا ۱۲ باشد.',
    );
  }
}

export type QuestionDraftInput = {
  type: string;
  difficulty: string;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices?: QuestionChoice[] | null;
  correctKey?: string | null;
  essayRubric?: string | null;
  source?: string | null;
  year?: number | null;
  visibility?: string | null;
  isActive?: boolean;
};

export type ValidatedQuestionDraft = {
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices: QuestionChoice[] | null;
  correctKey: string | null;
  essayRubric: string | null;
  source: string;
  year: number | null;
  visibility: QuestionVisibility;
  isActive: boolean;
};

export function validateQuestionDraft(
  input: QuestionDraftInput,
): ValidatedQuestionDraft {
  if (!isQuestionType(input.type)) {
    throw new ExamDomainError('VALIDATION', 'نوع سوال معتبر نیست.');
  }
  if (!isQuestionDifficulty(input.difficulty)) {
    throw new ExamDomainError('VALIDATION', 'سطح دشواری معتبر نیست.');
  }
  assertGrade(input.grade);
  if (!isSubjectId(input.subject)) {
    throw new ExamDomainError('VALIDATION', 'درس معتبر نیست.');
  }

  const topic = input.topic.trim().replace(/\s+/g, ' ');
  if (!topic || topic.length > TOPIC_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `مبحث باید بین ۱ تا ${TOPIC_MAX} نویسه باشد.`,
    );
  }

  const stem = input.stem.replace(/\r\n/g, '\n').trim();
  if (stem.length < 8 || stem.length > STEM_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `صورت سوال باید بین ۸ تا ${STEM_MAX} نویسه باشد.`,
    );
  }

  const visibility = input.visibility?.trim() || 'private';
  if (!isQuestionVisibility(visibility)) {
    throw new ExamDomainError('VALIDATION', 'سطح دسترسی سوال معتبر نیست.');
  }

  const source = input.source?.trim() || 'authored';
  if (source.length === 0 || source.length > SOURCE_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `منبع سوال باید حداکثر ${SOURCE_MAX} نویسه باشد.`,
    );
  }

  let year: number | null = null;
  if (input.year != null) {
    if (
      !Number.isInteger(input.year) ||
      input.year < 1300 ||
      input.year > 1500
    ) {
      throw new ExamDomainError(
        'VALIDATION',
        'سال منبع باید بین ۱۳۰۰ تا ۱۵۰۰ باشد.',
      );
    }
    year = input.year;
  }

  let choices: QuestionChoice[] | null = null;
  let correctKey: string | null = null;
  let essayRubric: string | null = null;

  if (input.type === 'multiple_choice') {
    choices = normalizeChoices(input.choices);
    const key = input.correctKey?.trim() ?? '';
    if (!choices.some((choice) => choice.key === key)) {
      throw new ExamDomainError(
        'VALIDATION',
        'کلید جواب باید یکی از گزینه‌ها باشد.',
      );
    }
    correctKey = key;
  } else {
    if (input.choices && input.choices.length > 0) {
      throw new ExamDomainError(
        'VALIDATION',
        'سوال تشریحی نباید گزینه داشته باشد.',
      );
    }
    const rubric = input.essayRubric?.trim() ?? '';
    if (rubric.length > RUBRIC_MAX) {
      throw new ExamDomainError(
        'VALIDATION',
        `راهنمای نمره‌دهی نباید بیش از ${RUBRIC_MAX} نویسه باشد.`,
      );
    }
    essayRubric = rubric.length > 0 ? rubric : null;
  }

  return {
    type: input.type,
    difficulty: input.difficulty,
    grade: input.grade,
    subject: input.subject,
    topic,
    stem,
    choices,
    correctKey,
    essayRubric,
    source,
    year,
    visibility,
    isActive: input.isActive !== false,
  };
}

function normalizeChoices(
  input: QuestionChoice[] | null | undefined,
): QuestionChoice[] {
  if (!Array.isArray(input)) {
    throw new ExamDomainError('VALIDATION', 'گزینه‌های سوال معتبر نیستند.');
  }
  const seen = new Set<string>();
  const choices: QuestionChoice[] = [];
  for (const item of input) {
    if (
      !item ||
      typeof item.key !== 'string' ||
      typeof item.text !== 'string'
    ) {
      throw new ExamDomainError('VALIDATION', 'گزینه‌های سوال معتبر نیستند.');
    }
    const key = item.key.trim();
    const text = item.text.trim();
    if (!key || key.length > 8) {
      throw new ExamDomainError('VALIDATION', 'کلید گزینه معتبر نیست.');
    }
    if (text.length === 0 || text.length > CHOICE_TEXT_MAX) {
      throw new ExamDomainError(
        'VALIDATION',
        `متن گزینه باید بین ۱ تا ${CHOICE_TEXT_MAX} نویسه باشد.`,
      );
    }
    if (seen.has(key)) {
      throw new ExamDomainError(
        'VALIDATION',
        'کلید گزینه‌ها نباید تکراری باشد.',
      );
    }
    seen.add(key);
    choices.push({ key, text });
  }
  if (choices.length < CHOICES_MIN || choices.length > CHOICES_MAX) {
    throw new ExamDomainError(
      'VALIDATION',
      `تعداد گزینه‌ها باید بین ${CHOICES_MIN} تا ${CHOICES_MAX} باشد.`,
    );
  }
  return choices;
}
