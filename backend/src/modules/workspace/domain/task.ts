import { isSubjectId } from '../../ai-tutor/domain/subjects';
import { WorkspaceDomainError } from './workspace.errors';
import { isDayKey } from './dates';

export const TASK_PRIORITIES = ['urgent', 'important', 'normal'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_KINDS = ['study', 'homework', 'exam'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const ESTIMATED_MINUTES_MIN = 5;
export const ESTIMATED_MINUTES_MAX = 480;
export const CALENDAR_RANGE_MAX_DAYS = 62;

export type TaskRecord = {
  id: string;
  studentId: string;
  createdByUserId: string | null;
  title: string;
  description: string | null;
  subject: string;
  dueDate: Date;
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  kind: TaskKind;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateTaskInput = {
  title: string;
  description?: string | null;
  subject: string;
  dueDate: string;
  estimatedMinutes: number;
  priority?: TaskPriority;
  kind?: TaskKind;
};

export type UpdateTaskInput = {
  title?: string;
  description?: string | null;
  subject?: string;
  dueDate?: string;
  estimatedMinutes?: number;
  priority?: TaskPriority;
  status?: TaskStatus;
  kind?: TaskKind;
};

export function isTaskPriority(value: string): value is TaskPriority {
  return (TASK_PRIORITIES as readonly string[]).includes(value);
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function isTaskKind(value: string): value is TaskKind {
  return (TASK_KINDS as readonly string[]).includes(value);
}

export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ');
}

export function normalizeDescription(
  description: string | null | undefined,
): string | null {
  if (description == null) return null;
  const trimmed = description.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function validateCreateTask(input: CreateTaskInput): {
  title: string;
  description: string | null;
  subject: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: TaskPriority;
  kind: TaskKind;
} {
  const title = normalizeTitle(input.title ?? '');
  if (title.length < 2) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'عنوان تسک باید حداقل ۲ نویسه باشد.',
    );
  }
  if (title.length > TITLE_MAX) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `عنوان تسک حداکثر ${TITLE_MAX} نویسه است.`,
    );
  }

  const description = normalizeDescription(input.description);
  if (description && description.length > DESCRIPTION_MAX) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `توضیحات حداکثر ${DESCRIPTION_MAX} نویسه است.`,
    );
  }

  if (!isSubjectId(input.subject)) {
    throw new WorkspaceDomainError('VALIDATION', 'درس انتخاب‌شده معتبر نیست.');
  }

  if (!isDayKey(input.dueDate)) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'تاریخ سررسید باید به‌صورت YYYY-MM-DD باشد.',
    );
  }

  const estimatedMinutes = Math.trunc(Number(input.estimatedMinutes));
  if (
    !Number.isFinite(estimatedMinutes) ||
    estimatedMinutes < ESTIMATED_MINUTES_MIN ||
    estimatedMinutes > ESTIMATED_MINUTES_MAX
  ) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      `مدت مطالعه باید بین ${ESTIMATED_MINUTES_MIN} تا ${ESTIMATED_MINUTES_MAX} دقیقه باشد.`,
    );
  }

  const priority = input.priority ?? 'normal';
  if (!isTaskPriority(priority)) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'اولویت باید فوری، مهم یا عادی باشد.',
    );
  }

  const kind = input.kind ?? 'study';
  if (!isTaskKind(kind)) {
    throw new WorkspaceDomainError(
      'VALIDATION',
      'نوع تسک باید مطالعه، تکلیف یا آزمون باشد.',
    );
  }

  return {
    title,
    description,
    subject: input.subject,
    dueDate: input.dueDate,
    estimatedMinutes,
    priority,
    kind,
  };
}

export function validateUpdateTask(input: UpdateTaskInput): UpdateTaskInput {
  const next: UpdateTaskInput = {};

  if (input.title !== undefined) {
    next.title = validateCreateTask({
      title: input.title,
      subject: 'math',
      dueDate: '2026-08-19',
      estimatedMinutes: 30,
    }).title;
  }

  if (input.description !== undefined) {
    next.description = normalizeDescription(input.description);
    if (next.description && next.description.length > DESCRIPTION_MAX) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        `توضیحات حداکثر ${DESCRIPTION_MAX} نویسه است.`,
      );
    }
  }

  if (input.subject !== undefined) {
    if (!isSubjectId(input.subject)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'درس انتخاب‌شده معتبر نیست.',
      );
    }
    next.subject = input.subject;
  }

  if (input.dueDate !== undefined) {
    if (!isDayKey(input.dueDate)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'تاریخ سررسید باید به‌صورت YYYY-MM-DD باشد.',
      );
    }
    next.dueDate = input.dueDate;
  }

  if (input.estimatedMinutes !== undefined) {
    const estimatedMinutes = Math.trunc(Number(input.estimatedMinutes));
    if (
      !Number.isFinite(estimatedMinutes) ||
      estimatedMinutes < ESTIMATED_MINUTES_MIN ||
      estimatedMinutes > ESTIMATED_MINUTES_MAX
    ) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        `مدت مطالعه باید بین ${ESTIMATED_MINUTES_MIN} تا ${ESTIMATED_MINUTES_MAX} دقیقه باشد.`,
      );
    }
    next.estimatedMinutes = estimatedMinutes;
  }

  if (input.priority !== undefined) {
    if (!isTaskPriority(input.priority)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'اولویت باید فوری، مهم یا عادی باشد.',
      );
    }
    next.priority = input.priority;
  }

  if (input.status !== undefined) {
    if (!isTaskStatus(input.status)) {
      throw new WorkspaceDomainError('VALIDATION', 'وضعیت تسک معتبر نیست.');
    }
    next.status = input.status;
  }

  if (input.kind !== undefined) {
    if (!isTaskKind(input.kind)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'نوع تسک باید مطالعه، تکلیف یا آزمون باشد.',
      );
    }
    next.kind = input.kind;
  }

  return next;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  important: 1,
  normal: 2,
};

const STATUS_RANK: Record<TaskStatus, number> = {
  todo: 0,
  in_progress: 1,
  done: 2,
};

const KIND_RANK: Record<TaskKind, number> = {
  exam: 0,
  homework: 1,
  study: 2,
};

export function compareTasks(a: TaskRecord, b: TaskRecord): number {
  const due = a.dueDate.getTime() - b.dueDate.getTime();
  if (due !== 0) return due;
  const status = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (status !== 0) return status;
  const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (priority !== 0) return priority;
  const kind = KIND_RANK[a.kind] - KIND_RANK[b.kind];
  if (kind !== 0) return kind;
  return a.createdAt.getTime() - b.createdAt.getTime();
}

export function applyStatusChange(
  current: TaskRecord,
  status: TaskStatus,
  now: Date,
): { status: TaskStatus; completedAt: Date | null } {
  if (status === 'done') {
    return { status, completedAt: current.completedAt ?? now };
  }
  return { status, completedAt: null };
}
