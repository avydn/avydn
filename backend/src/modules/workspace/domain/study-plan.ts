import { isSubjectId } from '../../ai-tutor/domain/subjects';
import { WorkspaceDomainError } from './workspace.errors';
import { addDayKey, isDayKey, weekdayIndexUtcDate } from './dates';
import { TITLE_MAX } from './task';

export const STUDY_PLAN_STATUSES = ['draft', 'active', 'archived'] as const;
export type StudyPlanStatus = (typeof STUDY_PLAN_STATUSES)[number];
export const STUDY_PLAN_ORIGINS = ['agent', 'manual'] as const;
export type StudyPlanOrigin = (typeof STUDY_PLAN_ORIGINS)[number];

export const PLAN_ITEMS_PER_DAY_MAX = 3;
export const PLAN_DAILY_MINUTES_DEFAULT = 60;
export const PLAN_DAILY_MINUTES_MIN = 30;
export const PLAN_DAILY_MINUTES_MAX = 480;
export const PLAN_ITEM_MINUTES_MIN = 5;
export const PLAN_ITEM_MINUTES_MAX = 480;

export type StudyPlanItemInput = {
  id?: string;
  day: string;
  subject: string;
  topic?: string | null;
  title: string;
  durationMinutes: number;
  kind?: 'study' | 'homework' | 'exam';
  sortOrder?: number;
};

export type StudyPlanItemRecord = {
  id: string;
  planId: string;
  day: string;
  subject: string;
  topic: string | null;
  title: string;
  durationMinutes: number;
  kind: 'study' | 'homework' | 'exam';
  taskId: string | null;
  sortOrder: number;
};

export type StudyPlanRecord = {
  id: string;
  studentId: string;
  title: string;
  weekStart: string;
  status: StudyPlanStatus;
  origin: StudyPlanOrigin;
  rationale: string | null;
  modelMeta: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  items: StudyPlanItemRecord[];
};

export type PlanConstraints = {
  dailyMinutes: number;
  daysOff: number[];
};

/** Iranian week starts on Saturday (weekday index 0). */
export function normalizeWeekStart(dayKey: string): string {
  if (!isDayKey(dayKey)) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'تاریخ شروع هفته نامعتبر است.',
    );
  }
  return addDayKey(dayKey, -weekdayIndexUtcDate(dayKey));
}

export function normalizeDaysOff(daysOff: number[] | undefined): number[] {
  const values = daysOff ?? [];
  if (
    !Array.isArray(values) ||
    values.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new WorkspaceDomainError('VALIDATION', 'روزهای تعطیل نامعتبراند.');
  }
  return [...new Set(values)].sort((a, b) => a - b);
}

export function normalizeDailyMinutes(value: number | undefined): number {
  const minutes = value ?? PLAN_DAILY_MINUTES_DEFAULT;
  if (
    !Number.isInteger(minutes) ||
    minutes < PLAN_DAILY_MINUTES_MIN ||
    minutes > PLAN_DAILY_MINUTES_MAX
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'ظرفیت روزانه باید بین ۳۰ تا ۴۸۰ دقیقه باشد.',
    );
  }
  return minutes;
}

export function validatePlanItems(
  items: StudyPlanItemInput[],
  weekStart: string,
  constraints: PlanConstraints,
): StudyPlanItemInput[] {
  const start = normalizeWeekStart(weekStart);
  const end = addDayKey(start, 6);
  if (!Array.isArray(items) || items.length === 0) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'برنامه باید حداقل یک آیتم داشته باشد.',
    );
  }
  const perDay = new Map<string, number>();
  const minutesPerDay = new Map<string, number>();
  const normalized = items.map((item, index) => {
    const title = (item.title ?? '').trim().replace(/\s+/g, ' ');
    if (title.length < 2 || title.length > TITLE_MAX) {
      throw new WorkspaceDomainError('VALIDATION', 'عنوان آیتم نامعتبر است.');
    }
    if (!isDayKey(item.day) || item.day < start || item.day > end) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'روز آیتم خارج از هفته برنامه است.',
      );
    }
    const weekday = weekdayIndexUtcDate(item.day);
    if (constraints.daysOff.includes(weekday)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'نمی‌توان در روز تعطیل آیتمی قرار داد.',
      );
    }
    if (!isSubjectId(item.subject)) {
      throw new WorkspaceDomainError('VALIDATION', 'درس آیتم نامعتبر است.');
    }
    if (
      !Number.isInteger(item.durationMinutes) ||
      item.durationMinutes < PLAN_ITEM_MINUTES_MIN ||
      item.durationMinutes > PLAN_ITEM_MINUTES_MAX
    ) {
      throw new WorkspaceDomainError('VALIDATION', 'مدت آیتم نامعتبر است.');
    }
    perDay.set(item.day, (perDay.get(item.day) ?? 0) + 1);
    minutesPerDay.set(
      item.day,
      (minutesPerDay.get(item.day) ?? 0) + item.durationMinutes,
    );
    return {
      ...item,
      title,
      topic: item.topic?.trim() || null,
      kind: item.kind ?? 'study',
      sortOrder: item.sortOrder ?? index,
    };
  });

  for (const [day, count] of perDay) {
    if (count > PLAN_ITEMS_PER_DAY_MAX) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'هر روز حداکثر سه آیتم مجاز است.',
      );
    }
    if ((minutesPerDay.get(day) ?? 0) > constraints.dailyMinutes) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'مجموع زمان آیتمها از ظرفیت روزانه تجاوز کرد.',
      );
    }
  }
  return normalized;
}

export function assertApplyEligible(plan: StudyPlanRecord): void {
  if (plan.status !== 'draft') {
    throw new WorkspaceDomainError(
      'CONFLICT',
      'فقط برنامه پیشنویس قابل اعمال است.',
    );
  }
}

export function weekEnd(weekStart: string): string {
  return addDayKey(normalizeWeekStart(weekStart), 6);
}
