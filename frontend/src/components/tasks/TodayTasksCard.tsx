"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ListTodo, RefreshCw } from "lucide-react";
import { listTasks, updateTask } from "@/lib/api/tasks";
import { getSubjectLabel } from "@/lib/curriculum";
import type { SubjectId } from "@/lib/auth/types";
import type { TaskSummaryView } from "@/lib/desktop/types";
import {
  KIND_LABELS,
  PRIORITY_LABELS,
  TaskError,
  formatFaShortDay,
  formatMinutes,
  type TaskKind,
  type TaskPriority,
} from "@/lib/tasks/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { DashboardPanel, PanelHeader } from "@/components/dashboard/ui";

type TodayTask = TaskSummaryView;

export type TodayTasksData = {
  items: TaskSummaryView[];
  overdue: number;
  estimatedMinutesToday: number;
};

type TodayTasksCardProps = {
  studentId?: string;
  delay?: number;
  className?: string;
  /** Supplied by the desktop aggregate: skips the card's own fetch. */
  data?: TodayTasksData;
  error?: string | null;
  onRetry?: () => void;
};

export function TodayTasksCard({
  studentId,
  delay = 0.08,
  className = "",
  data,
  error: externalError = null,
  onRetry,
}: TodayTasksCardProps) {
  const [tasks, setTasks] = useState<TodayTask[]>([]);
  const [overdue, setOverdue] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await listTasks({ studentId });
        if (cancelled) return;
        const open = list.items
          .filter((task) => task.status !== "done")
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .slice(0, 5);
        setTasks(open);
        setOverdue(list.summary.overdue);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof TaskError ? err.message : "بارگذاری تسک‌ها ناموفق بود. دوباره تلاش کنید.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, data]);

  async function toggle(task: TodayTask) {
    if (data) return;
    try {
      const next = await updateTask(task.id, {
        status: task.status === "done" ? "todo" : "done",
      });
      setTasks((current) =>
        current.map((item) => (item.id === next.id ? next : item)),
      );
    } catch {
      setError("تغییر وضعیت تسک ناموفق بود. دوباره تلاش کنید.");
    }
  }

  const items: TodayTask[] = data ? [...data.items] : tasks;
  const shownError = externalError ?? error;

  return (
    <DashboardPanel
      delay={delay}
      className={`flex h-full flex-col ${className}`}
    >
      <PanelHeader
        icon={ListTodo}
        title="تسک‌های امروز"
        description={
          (data ? data.overdue : overdue) > 0
            ? `${toFaDigits(data ? data.overdue : overdue)} مورد عقبافتاده`
            : "برنامه مطالعه و تکلیف"
        }
        action={
          <Link
            href="/tasks"
            className="text-xs font-bold text-primary-deep hover:text-primary-strong"
          >
            میز کار
          </Link>
        }
      />
      {shownError ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-fg">{shownError}</p>
          {onRetry ? (
            <button type="button" className="btn-secondary btn-compact" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              تلاش دوباره
            </button>
          ) : null}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm leading-6 text-muted-fg">
          تسک بازی برای امروز نیست. از میز کار برنامه جدید بسازید.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5">
          {items.map((task) => (
            <li
              key={task.id}
              className="flex items-start gap-2 rounded-xl border border-border/70 px-2.5 py-2"
            >
              {!data ? (
                <button
                  type="button"
                  onClick={() => void toggle(task)}
                  className="mt-0.5 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl"
                  aria-label="تغییر وضعیت"
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md border ${
                      task.status === "done"
                        ? "border-primary-strong bg-primary-strong text-on-primary"
                        : "border-border"
                    }`}
                    aria-hidden
                  >
                    <Check className="h-4 w-4" aria-hidden />
                  </span>
                </button>
              ) : null}
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-bold leading-5 ${task.status === "done" ? "line-through text-muted-fg" : ""}`}
                >
                  {task.title}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-fg">
                  {getSubjectLabel(task.subject as SubjectId)} · {KIND_LABELS[task.kind as TaskKind]} ·{" "}
                  {PRIORITY_LABELS[task.priority as TaskPriority]} · {formatFaShortDay(task.dueDate)} ·{" "}
                  {formatMinutes(task.estimatedMinutes)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardPanel>
  );
}
