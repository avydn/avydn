import {
  addDayKey,
  dateToDayKey,
  eachDayKey,
  isIranianWeekend,
  tehranDayKey,
} from './dates';
import { compareTasks, type TaskRecord } from './task';

export type TaskSummary = {
  overdue: number;
  dueToday: number;
  dueThisWeek: number;
  open: number;
  completedThisWeek: number;
  estimatedMinutesToday: number;
};

export type CalendarDay = {
  date: string;
  isToday: boolean;
  isWeekend: boolean;
  tasks: TaskRecord[];
};

export function buildTaskSummary(
  tasks: TaskRecord[],
  now = new Date(),
): TaskSummary {
  const today = tehranDayKey(now);
  const weekEnd = addDayKey(today, 6);
  const weekStart = today;

  let overdue = 0;
  let dueToday = 0;
  let dueThisWeek = 0;
  let open = 0;
  let completedThisWeek = 0;
  let estimatedMinutesToday = 0;

  for (const task of tasks) {
    const due = dateToDayKey(task.dueDate);
    const openTask = task.status !== 'done';
    if (openTask) open += 1;
    if (openTask && due < today) overdue += 1;
    if (openTask && due === today) {
      dueToday += 1;
      estimatedMinutesToday += task.estimatedMinutes;
    }
    if (openTask && due >= weekStart && due <= weekEnd) dueThisWeek += 1;
    if (
      task.status === 'done' &&
      task.completedAt &&
      tehranDayKey(task.completedAt) >= weekStart &&
      tehranDayKey(task.completedAt) <= weekEnd
    ) {
      completedThisWeek += 1;
    }
  }

  return {
    overdue,
    dueToday,
    dueThisWeek,
    open,
    completedThisWeek,
    estimatedMinutesToday,
  };
}

export function buildCalendarDays(
  tasks: TaskRecord[],
  from: string,
  to: string,
  now = new Date(),
): CalendarDay[] {
  const today = tehranDayKey(now);
  const byDay = new Map<string, TaskRecord[]>();
  for (const task of tasks) {
    const due = dateToDayKey(task.dueDate);
    if (due < from || due > to) continue;
    const list = byDay.get(due) ?? [];
    list.push(task);
    byDay.set(due, list);
  }

  return eachDayKey(from, to).map((date) => ({
    date,
    isToday: date === today,
    isWeekend: isIranianWeekend(date),
    tasks: (byDay.get(date) ?? []).slice().sort(compareTasks),
  }));
}
