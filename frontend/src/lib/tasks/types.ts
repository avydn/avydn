export type TaskPriority = "urgent" | "important" | "normal";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskKind = "study" | "homework" | "exam";

export type Task = {
  id: string;
  studentId: string;
  createdByUserId: string | null;
  title: string;
  description: string | null;
  subject: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  kind: TaskKind;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskSummary = {
  overdue: number;
  dueToday: number;
  dueThisWeek: number;
  open: number;
  completedThisWeek: number;
  estimatedMinutesToday: number;
};

export type TaskList = {
  studentId: string;
  items: Task[];
  summary: TaskSummary;
};

export type CalendarDay = {
  date: string;
  isToday: boolean;
  isWeekend: boolean;
  tasks: Task[];
};

export type TaskCalendar = {
  studentId: string;
  from: string;
  to: string;
  today: string;
  days: CalendarDay[];
  summary: TaskSummary;
};

export type CreateTaskInput = {
  title: string;
  description?: string | null;
  subject: string;
  dueDate: string;
  estimatedMinutes: number;
  priority?: TaskPriority;
  kind?: TaskKind;
  studentId?: string;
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

export class TaskError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "TaskError";
    this.code = code;
  }
}

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  urgent: "فوری",
  important: "مهم",
  normal: "عادی",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "انجام نشده",
  in_progress: "در حال انجام",
  done: "انجام شد",
};

export const KIND_LABELS: Record<TaskKind, string> = {
  study: "مطالعه",
  homework: "تکلیف",
  exam: "آزمون",
};

import {
  formatJalaliDay,
  formatJalaliShortDay,
} from "@/lib/calendar/jalali";

export const EFFORT_OPTIONS = [15, 25, 30, 45, 60, 90, 120] as const;

export function formatFaDay(dayKey: string): string {
  return formatJalaliDay(dayKey);
}

export function formatFaShortDay(dayKey: string): string {
  return formatJalaliShortDay(dayKey);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${new Intl.NumberFormat("fa-IR").format(minutes)} دقیقه`;
  }
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    return `${new Intl.NumberFormat("fa-IR").format(hours)} ساعت`;
  }
  return `${new Intl.NumberFormat("fa-IR").format(minutes)} دقیقه`;
}
