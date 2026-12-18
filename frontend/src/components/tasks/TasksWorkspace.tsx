"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import {
  createTask,
  deleteTask,
  getTaskCalendar,
  listTasks,
  updateTask,
} from "@/lib/api/tasks";
import { getSubjectLabel } from "@/lib/curriculum";
import type { SubjectId, User } from "@/lib/auth/types";
import { ErrorState } from "@/components/ui/ErrorState";
import { TaskForm } from "@/components/tasks/TaskForm";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DashboardPage, DashboardPanel, PageHero } from "@/components/dashboard/ui";
import {
  JALALI_WEEKDAYS,
  addJalaliMonth,
  formatJalaliDay,
  formatJalaliMonthYear,
  jalaliDayNumber,
  jalaliMonthRange,
  jalaliWeekdayIndex,
  tehranJalaliToday,
  toFaDigits,
} from "@/lib/calendar/jalali";
import {
  KIND_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TaskError,
  formatFaDay,
  formatMinutes,
  type CalendarDay,
  type CreateTaskInput,
  type Task,
  type TaskCalendar,
  type TaskList,
  type TaskPriority,
  type TaskStatus,
  type TaskSummary,
} from "@/lib/tasks/types";

type ViewMode = "list" | "calendar";

const WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

function priorityClass(priority: TaskPriority): string {
  if (priority === "urgent") return "border-accent/40 bg-accent/10 text-accent-ink";
  if (priority === "important") return "border-primary/35 bg-soft text-primary-strong";
  return "border-border bg-soft/40 text-muted-fg";
}

function emptySummary(): TaskSummary {
  return {
    overdue: 0,
    dueToday: 0,
    dueThisWeek: 0,
    open: 0,
    completedThisWeek: 0,
    estimatedMinutesToday: 0,
  };
}

export function TasksWorkspace() {
  const { user } = useAuth();
  const [children, setChildren] = useState<User[]>([]);
  const [childrenReady, setChildrenReady] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [list, setList] = useState<TaskList | null>(null);
  const [calendar, setCalendar] = useState<TaskCalendar | null>(null);
  const [view, setView] = useState<ViewMode>("list");
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDeleteTask, setPendingDeleteTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [jalaliMonth, setJalaliMonth] = useState(() => {
    const today = tehranJalaliToday();
    return { jy: today.jy, jm: today.jm };
  });

  const isParent = user?.role === "parent";
  const selectedChild = children.find((child) => child.id === studentId) ?? null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      if (user.role !== "parent") return;
      try {
        const nextChildren = await fetchMyChildren();
        if (cancelled) return;
        setChildren(nextChildren);
        setStudentId((current) =>
          current && nextChildren.some((child) => child.id === current)
            ? current
            : (nextChildren[0]?.id ?? ""),
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof TaskError ? err.message : "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setChildrenReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  useEffect(() => {
    if (!user) return;
    if (isParent && !studentId) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const query = {
          studentId: isParent ? studentId : undefined,
          status: status || undefined,
        };
        const range = jalaliMonthRange(jalaliMonth.jy, jalaliMonth.jm);
        const [nextList, nextCalendar] = await Promise.all([
          listTasks(query),
          getTaskCalendar({
            studentId: isParent ? studentId : undefined,
            ...range,
          }),
        ]);
        if (cancelled) return;
        setList(nextList);
        setCalendar(nextCalendar);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof TaskError ? err.message : "بارگذاری تسک‌ها ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isParent, studentId, status, jalaliMonth, reloadKey]);

  const summary = list?.summary ?? calendar?.summary ?? emptySummary();
  const items = list?.items ?? [];

  const calendarCells = useMemo(() => {
    const days = calendar?.days ?? [];
    if (days.length === 0) return [];
    const pad = jalaliWeekdayIndex(days[0]!.date);
    return [...Array<CalendarDay | null>(pad).fill(null), ...days];
  }, [calendar]);

  const monthLabel = formatJalaliMonthYear(jalaliMonth.jy, jalaliMonth.jm);

  async function reload() {
    if (!user) return;
    const query = {
      studentId: isParent ? studentId : undefined,
      status: status || undefined,
    };
    const range = jalaliMonthRange(jalaliMonth.jy, jalaliMonth.jm);
    const [nextList, nextCalendar] = await Promise.all([
      listTasks(query),
      getTaskCalendar({
        studentId: isParent ? studentId : undefined,
        ...range,
      }),
    ]);
    setList(nextList);
    setCalendar(nextCalendar);
  }

  async function handleCreate(input: CreateTaskInput) {
    setSubmitting(true);
    setFormError(null);
    try {
      if (editing) {
        await updateTask(editing.id, {
          title: input.title,
          description: input.description,
          subject: input.subject,
          dueDate: input.dueDate,
          estimatedMinutes: input.estimatedMinutes,
          priority: input.priority,
          kind: input.kind,
        });
      } else {
        await createTask(input);
      }
      setFormOpen(false);
      setEditing(null);
      await reload();
    } catch (err) {
      setFormError(err instanceof TaskError ? err.message : "ذخیره تسک ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleDone(task: Task) {
    try {
      await updateTask(task.id, {
        status: task.status === "done" ? "todo" : "done",
      });
      await reload();
    } catch (err) {
      setError(err instanceof TaskError ? err.message : "تغییر وضعیت ناموفق بود. دوباره تلاش کنید.");
    }
  }

  function requestDelete(task: Task) {
    setPendingDeleteTask(task);
  }

  async function confirmDelete() {
    if (!pendingDeleteTask || deletingTask) return;
    const task = pendingDeleteTask;
    setDeletingTask(true);
    try {
      await deleteTask(task.id);
      setPendingDeleteTask(null);
      if (editing?.id === task.id) {
        setFormOpen(false);
        setEditing(null);
      }
      await reload();
    } catch (err) {
      setError(err instanceof TaskError ? err.message : "حذف تسک ناموفق بود. دوباره تلاش کنید.");
      setPendingDeleteTask(null);
    } finally {
      setDeletingTask(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setFormError(null);
    setFormOpen(true);
  }

  if (!user) return null;

  if (isParent && childrenReady && children.length === 0 && !error) {
    return (
      <DashboardPage>
        <DashboardPanel padding="p-8" className="mx-auto max-w-lg text-center">
          <p className="font-bold">هنوز فرزندی به حساب شما متصل نیست.</p>
          <p className="mt-2 text-sm leading-7 text-muted-fg">
            کد دعوت دانش‌آموز را در پروفایل وارد کنید تا بتوانید تسک‌های او را تعریف و پیگیری کنید.
          </p>
          <Link href="/profile" className="btn-primary mt-5 inline-flex">
            پروفایل و کد دعوت
          </Link>
        </DashboardPanel>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="میز کار هوشمند"
        title="تسک‌های آموزشی"
        description="تعریف، اولویت‌بندی و پیگیری مطالعه روزانه در فهرست و تقویم شمسی."
        action={
          <button type="button" className="btn-primary btn-compact w-full sm:w-auto" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            تسک جدید
          </button>
        }
        meta={
          isParent && children.length > 0 ? (
            <label className="mt-3 block max-w-xs">
              <span className="mb-1 block text-xs font-semibold text-muted-fg">فرزند</span>
              <select
                className="field-control min-h-11"
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
              >
                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.profile.fullName || "دانش‌آموز"}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        }
      />

      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="عقب‌افتاده" value={summary.overdue} tone="accent" />
        <SummaryCard label="سررسید امروز" value={summary.dueToday} />
        <SummaryCard label="تا ۷ روز آینده" value={summary.dueThisWeek} />
        <SummaryCard
          label="انجام‌شده این هفته"
          value={summary.completedThisWeek}
        />
      </ul>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-border bg-surface p-1">
          <ViewButton active={view === "list"} onClick={() => setView("list")} icon={ListTodo}>
            فهرست
          </ViewButton>
          <ViewButton
            active={view === "calendar"}
            onClick={() => setView("calendar")}
            icon={CalendarDays}
          >
            تقویم
          </ViewButton>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-muted-fg">وضعیت</span>
          <select
            className="field-control min-h-11 w-44"
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus | "")}
          >
            <option value="">همه</option>
            <option value="todo">{STATUS_LABELS.todo}</option>
            <option value="in_progress">{STATUS_LABELS.in_progress}</option>
            <option value="done">{STATUS_LABELS.done}</option>
          </select>
        </label>
      </div>

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey((key) => key + 1)}
          className="mt-4"
        />
      ) : null}

      {isParent && !childrenReady ? (
        <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3">
          <div
            className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
            role="status"
            aria-label="در حال بارگذاری"
          />
        </div>
      ) : loading ? (
        <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3">
          <div
            className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
            role="status"
            aria-label="در حال بارگذاری تسک‌ها"
          />
        </div>
      ) : view === "list" ? (
        <TaskListView
          items={items}
          onToggle={toggleDone}
          onEdit={openEdit}
          onDelete={requestDelete}
        />
      ) : (
        <CalendarView
          monthLabel={monthLabel}
          cells={calendarCells}
          onPrev={() =>
            setJalaliMonth((current) => addJalaliMonth(current.jy, current.jm, -1))
          }
          onNext={() =>
            setJalaliMonth((current) => addJalaliMonth(current.jy, current.jm, 1))
          }
          onSelect={openEdit}
        />
      )}

      {formOpen ? (
        <TaskForm
          user={user}
          child={selectedChild}
          initial={editing}
          submitting={submitting}
          error={formError}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSubmit={handleCreate}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDeleteTask !== null}
        title="حذف تسک"
        description={
          pendingDeleteTask
            ? `تسک «${pendingDeleteTask.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف تسک"
        busy={deletingTask}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteTask(null)}
      />
    </DashboardPage>
  );
}

function SummaryCard({
  label,
  value,
  tone = "primary",
}: {
  label: string;
  value: number;
  tone?: "primary" | "accent";
}) {
  return (
    <li className="rounded-xl border border-border/70 bg-surface/92 px-3.5 py-3 shadow-[var(--shadow-card)]">
      <p className="text-[11px] font-semibold text-muted-fg">{label}</p>
      <p
        className={`mt-0.5 text-2xl font-extrabold leading-none ${
          tone === "accent" && value > 0 ? "text-accent-ink" : "text-primary-deep"
        }`}
      >
        {toFaDigits(value)}
      </p>
    </li>
  );
}

function ViewButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof ListTodo;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
        active ? "bg-soft text-primary-strong" : "text-muted-fg hover:text-foreground"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {children}
    </button>
  );
}

function TaskListView({
  items,
  onToggle,
  onEdit,
  onDelete,
}: {
  items: Task[];
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-10 text-center">
        <p className="font-bold">هنوز تسکی ثبت نشده.</p>
        <p className="mt-1 text-sm text-muted-fg">
          اولین برنامه مطالعه یا تکلیف را با دکمه «تسک جدید» بسازید.
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-4 grid gap-3 xl:grid-cols-2">
      {items.map((task) => (
        <li
          key={task.id}
          className="rounded-2xl border border-border/70 bg-surface/92 p-3.5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => onToggle(task)}
              className={`mt-0.5 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border ${
                task.status === "done"
                  ? "border-primary-strong bg-primary-strong text-on-primary"
                  : "border-border bg-surface text-transparent"
              }`}
              aria-label={task.status === "done" ? "بازگرداندن به انجام‌نشده" : "علامت انجام شد"}
            >
              <Check className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="min-w-0 flex-1 cursor-pointer text-start"
            >
              <p
                className={`font-bold ${task.status === "done" ? "text-muted-fg line-through" : ""}`}
              >
                {task.title}
              </p>
              <p className="mt-1 text-xs text-muted-fg">
                {getSubjectLabel(task.subject as SubjectId)} · {KIND_LABELS[task.kind]} ·{" "}
                {formatFaDay(task.dueDate)} · {formatMinutes(task.estimatedMinutes)}
                {task.status === "in_progress" ? " · در حال انجام" : ""}
              </p>
              {task.description ? (
                <p className="mt-2 text-sm leading-6 text-muted-fg">{task.description}</p>
              ) : null}
            </button>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${priorityClass(task.priority)}`}
              >
                {PRIORITY_LABELS[task.priority]}
              </span>
              <button
                type="button"
                onClick={() => onDelete(task)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-muted-fg hover:bg-soft hover:text-accent-ink"
                aria-label="حذف تسک"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function CalendarView({
  monthLabel,
  cells,
  onPrev,
  onNext,
  onSelect,
}: {
  monthLabel: string;
  cells: Array<CalendarDay | null>;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (task: Task) => void;
}) {
  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-border/70 bg-surface/92 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <button
          type="button"
          onClick={onPrev}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border"
          aria-label="ماه شمسی قبل"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <h2 className="text-sm font-extrabold sm:text-base">{monthLabel}</h2>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border"
          aria-label="ماه شمسی بعد"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 border-b border-border/60 bg-soft/40 text-center text-xs font-bold text-muted-fg">
        {WEEKDAYS.map((day, index) => (
          <div key={day} className="py-2" title={JALALI_WEEKDAYS[index]}>
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((day, index) => (
          <div
            key={day?.date ?? `pad-${index}`}
            className={`min-h-[6.5rem] border-e border-b border-border/50 p-1.5 last:border-e-0 ${
              day?.isToday ? "bg-soft/50" : ""
            } ${day?.isWeekend ? "bg-background/80" : ""}`}
            title={day ? formatJalaliDay(day.date) : undefined}
          >
            {day ? (
              <>
                <p
                  className={`flex items-center justify-between gap-1 text-sm font-extrabold ${
                    day.isToday ? "text-primary-deep" : "text-foreground"
                  }`}
                >
                  <span>{jalaliDayNumber(day.date)}</span>
                  {day.isToday ? (
                    <span className="text-[10px] font-bold text-primary-deep">امروز</span>
                  ) : null}
                </p>
                <ul className="mt-1 space-y-1">
                  {day.tasks.slice(0, 3).map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(task)}
                        className={`block w-full truncate rounded-md px-1 py-0.5 text-start text-[10px] font-bold ${priorityClass(task.priority)} ${
                          task.status === "done" ? "opacity-50 line-through" : ""
                        }`}
                      >
                        {task.title}
                      </button>
                    </li>
                  ))}
                  {day.tasks.length > 3 ? (
                    <li className="text-[10px] text-muted-fg">
                      +{toFaDigits(day.tasks.length - 3)}
                    </li>
                  ) : null}
                </ul>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
