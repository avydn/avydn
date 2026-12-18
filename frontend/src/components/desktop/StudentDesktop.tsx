"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, SlidersHorizontal, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/contexts/auth-context";
import { getSubjectLabel } from "@/lib/curriculum";
import type { SubjectId } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { formatMinutes } from "@/lib/tasks/types";
import {
  getDesktop,
  updateDashboardPrefs,
} from "@/lib/api/desktop";
import {
  type DashboardWidgetPref,
  type DesktopResponse,
  type WidgetId,
} from "@/lib/desktop/types";
import {
  DashboardPage,
  DashboardSkeleton,
  PageHero,
  timeGreeting,
} from "@/components/dashboard/ui";
import { TodayTasksCard } from "@/components/tasks/TodayTasksCard";
import { CustomizeDrawer } from "./CustomizeDrawer";
import { WidgetGrid } from "./WidgetGrid";
import { WidgetShell, type WidgetStatus } from "./WidgetShell";

/** Sections owned by later phases: never rendered until their data exists. */
const FUTURE_WIDGETS = new Set<WidgetId>([]);

const SPANS: Record<WidgetId, string> = {
  greeting: "xl:col-span-4",
  studyToday: "xl:col-span-2",
  todayTasks: "xl:col-span-4",
  activePlan: "xl:col-span-4",
  weakTopics: "xl:col-span-4",
  nextExam: "xl:col-span-3",
  lastExamScore: "xl:col-span-3",
  rankEstimate: "xl:col-span-4",
  weeklyTrend: "xl:col-span-6",
  tutorQuickAsk: "xl:col-span-4",
  messagesUnread: "xl:col-span-2",
};

function statusOf(data: DesktopResponse, id: WidgetId): WidgetStatus {
  if (data.availability[id] === "unavailable") return "error";
  switch (id) {
    case "studyToday":
      return data.widgets.studyToday ? "ok" : "empty";
    case "activePlan":
      return data.widgets.activePlan?.itemsToday.length ? "ok" : "empty";
    case "messagesUnread":
      return data.availability.messagesUnread === "ok" ? "ok" : "error";
    case "rankEstimate":
      return data.widgets.rankEstimate?.enabled ? "ok" : "empty";
    case "todayTasks":
      return data.widgets.todayTasks?.items.length ? "ok" : "empty";
    case "weakTopics":
      return data.widgets.weakTopics.length ? "ok" : "empty";
    case "weeklyTrend":
      return data.widgets.weeklyTrend.length ? "ok" : "empty";
    case "nextExam":
      return data.widgets.nextExam ? "ok" : "empty";
    case "lastExamScore":
      return data.widgets.lastExamScore ? "ok" : "empty";
    default:
      return "ok";
  }
}

export function StudentDesktop() {
  const { user } = useAuth();
  const [data, setData] = useState<DesktopResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const reload = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    const next = await getDesktop();
    setData(next);
    return next;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "بارگذاری خانه ناموفق بود. دوباره تلاش کنید.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reload]);

  async function savePrefs(widgets: DashboardWidgetPref[]) {
    if (!data) return;
    const previous = data.prefs.widgets;
    setSaving(true);
    setSaveError(null);
    // Optimistic: reorder immediately, then reconcile with the server result.
    setData({
      ...data,
      prefs: { ...data.prefs, widgets: widgets.map((w) => ({ ...w })) },
    });
    try {
      const saved = await updateDashboardPrefs(widgets);
      setData((current) =>
        current ? { ...current, prefs: saved } : current,
      );
      setDrawerOpen(false);
    } catch (err) {
      setData((current) =>
        current
          ? { ...current, prefs: { ...current.prefs, widgets: previous } }
          : current,
      );
      setSaveError(
        err instanceof Error ? err.message : "ذخیره تنظیمات خانه ناموفق بود. دوباره تلاش کنید.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;

  if (loading && !data) {
    return (
      <DashboardSkeleton label="در حال بارگذاری خانه دانشآموز" />
    );
  }

  if (!data || error) {
    return (
      <DashboardPage>
        <div className="mx-auto max-w-lg rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="font-extrabold">خانه بارگذاری نشد.</p>
          <p className="mt-2 text-sm leading-7 text-muted-fg">{error}</p>
          <button
            type="button"
            className="btn-primary mt-5 inline-flex items-center gap-2"
            onClick={() => {
              reload()
                .catch((err: unknown) =>
                  setError(
                    err instanceof Error
                      ? err.message
                      : "بارگذاری خانه ناموفق بود. دوباره تلاش کنید.",
                  ),
                )
                .finally(() => setLoading(false));
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            تلاش دوباره
          </button>
        </div>
      </DashboardPage>
    );
  }

  const visible = data.prefs.widgets
    .filter((widget) => widget.visible && !FUTURE_WIDGETS.has(widget.id))
    .sort((a, b) => a.order - b.order);

  return (
    <DashboardPage>
      <PageHero
        kicker={`${timeGreeting()} ${data.student.fullName.split(" ")[0] ?? ""}`}
        title="خانه من"
        description="یک نگاه کوتاه به مطالعه، تسک‌ها و روند پیشرفت امروزتان."
        action={
          <button
            type="button"
            className="btn-secondary btn-compact w-full sm:w-auto"
            onClick={() => {
              setSaveError(null);
              setDrawerOpen(true);
            }}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            شخصی‌سازی خانه
          </button>
        }
      />

      <WidgetGrid className="mt-4">
        {visible.map((widget, index) =>
          renderWidget(widget.id, data, index * 0.04, () => {
            void reload()
              .catch((err: unknown) =>
                setError(
                  err instanceof Error ? err.message : "بارگذاری خانه ناموفق بود.",
                ),
              )
              .finally(() => setLoading(false));
          }),
        )}
      </WidgetGrid>

      <CustomizeDrawer
        key={drawerOpen ? "open" : "closed"}
        open={drawerOpen}
        prefs={data.prefs}
        onClose={() => {
          setDrawerOpen(false);
          setSaveError(null);
        }}
        onSave={(widgets) => void savePrefs(widgets)}
        saving={saving}
        error={saveError}
      />
    </DashboardPage>
  );
}

function renderWidget(
  id: WidgetId,
  data: DesktopResponse,
  delay: number,
  onRetry: () => void,
) {
  const status = statusOf(data, id);
  const shell = (children: ReactNode, href?: string, empty?: boolean) => (
    <WidgetShell
      key={id}
      id={id}
      href={href}
      status={empty ? "empty" : status}
      onRetry={onRetry}
      delay={delay}
      className={SPANS[id]}
    >
      {children}
    </WidgetShell>
  );

  switch (id) {
    case "greeting":
      return shell(
        <div>
          <p className="text-sm leading-7 text-muted-fg">
            زنجیره مطالعه {toFaDigits(data.widgets.greeting.streakDays)} روزه ·
            نمره کلی {toFaDigits(data.widgets.greeting.overallScore)}
          </p>
          <p className="mt-1 text-xs font-bold text-primary-deep">
            {data.widgets.greeting.weeklyDelta >= 0 ? "+" : ""}
            {toFaDigits(data.widgets.greeting.weeklyDelta)} امتیاز نسبت به شش هفته قبل
          </p>
        </div>,
        "/study",
      );
    case "studyToday": {
      const value = data.widgets.studyToday;
      return shell(
        <div>
          <p className="font-sans text-3xl font-extrabold tabular-nums text-primary-deep">
            {toFaDigits(value?.minutes ?? 0)}
          </p>
          <p className="mt-1 text-xs text-muted-fg">
            دقیقه امروز {value?.targetMinutes != null ? `از هدف ${formatMinutes(value.targetMinutes)}` : "بدون هدف هفتگی"}
          </p>
          <p className="mt-1 text-xs text-muted-fg">
            {toFaDigits(value?.weekMinutes ?? 0)} دقیقه در هفته جاری
          </p>
        </div>,
        "/study",
        !value,
      );
    }
    case "todayTasks": {
      const value = data.widgets.todayTasks;
      return (
        <TodayTasksCard
          key={id}
          delay={delay}
          data={
            value
              ? {
                  items: value.items,
                  overdue: value.overdue,
                  estimatedMinutesToday: value.estimatedMinutesToday,
                }
              : undefined
          }
          error={status === "error" ? "بارگذاری تسک‌ها ناموفق بود. دوباره تلاش کنید." : null}
          onRetry={onRetry}
          className={SPANS[id]}
        />
      );
    }
    case "activePlan": {
      const value = data.widgets.activePlan;
      return shell(
        value ? (
          <div>
            <p className="text-sm font-extrabold">{value.title}</p>
            <ul className="mt-2 space-y-1">
              {value.itemsToday.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate">{item.title}</span>
                  <span className="shrink-0 text-muted-fg">
                    {toFaDigits(item.durationMinutes)} دقیقه
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-muted-fg">برنامه فعالی برای امروز ندارید.</p>
        ),
        "/planner",
        !value,
      );
    }
    case "weakTopics":
      return shell(
        <ul className="space-y-1.5">
          {data.widgets.weakTopics.map((topic) => (
            <li key={topic.id}>
              <Link
                className="block rounded-lg px-2 py-1 text-sm hover:bg-soft/60"
                href={`/chat?subject=${encodeURIComponent(topic.subject)}&prompt=${encodeURIComponent(topic.topic)}`}
              >
                <span className="font-bold">{topic.topic}</span>
                <span className="float-start text-xs text-muted-fg">
                  {getSubjectLabel(topic.subject as SubjectId)} · {toFaDigits(topic.mastery)}٪
                </span>
              </Link>
            </li>
          ))}
        </ul>,
        undefined,
        data.widgets.weakTopics.length === 0,
      );
    case "weeklyTrend":
      return shell(
        <div className="flex h-32 items-end gap-2">
          {data.widgets.weeklyTrend.map((week) => {
            const max = Math.max(
              1,
              ...data.widgets.weeklyTrend.map((point) => point.score),
            );
            return (
              <div
                key={week.weekLabel}
                className="flex h-full flex-1 flex-col justify-end gap-1"
              >
                <div
                  className="w-full rounded-t-md bg-primary/70"
                  style={{ height: `${(week.score / max) * 100}%` }}
                  title={`${week.weekLabel}: ${toFaDigits(week.score)}`}
                  aria-hidden
                />
                <span className="truncate text-center text-[10px] text-muted-fg">
                  {week.weekLabel}
                </span>
              </div>
            );
          })}
        </div>,
        undefined,
        data.widgets.weeklyTrend.length === 0,
      );
    case "nextExam": {
      const value = data.widgets.nextExam;
      return shell(
        <div>
          <p className="text-base font-extrabold">{value?.title ?? "آزمون بعدی"}</p>
          <p className="mt-1 text-xs text-muted-fg">
            {value
              ? `${getSubjectLabel(value.subject as SubjectId)} · آماده برای شرکت`
              : "آزمون آماده‌ای وجود ندارد."}
          </p>
        </div>,
        value ? `/exams/${value.examId}` : "/exams",
        !value,
      );
    }
    case "lastExamScore": {
      const value = data.widgets.lastExamScore;
      return shell(
        <div>
          <p className="font-sans text-3xl font-extrabold tabular-nums text-primary-deep">
            {value ? toFaDigits(String(value.score)) : "—"}
          </p>
          <p className="mt-1 text-xs text-muted-fg">
            {value
              ? `${value.examTitle} · از ${toFaDigits(String(value.maxScore))} نمره`
              : "هنوز آزمونی ارسال نکرده‌اید."}
          </p>
        </div>,
        value ? `/exams/attempts/${value.attemptId}/result` : "/exams",
        !value,
      );
    }
    case "rankEstimate": {
      const value = data.widgets.rankEstimate;
      return shell(
        value?.enabled ? (
          <div>
            <p className="font-sans text-3xl font-extrabold tabular-nums text-primary-deep">
              {toFaDigits(value.traz)}
            </p>
            <p className="mt-1 text-xs text-muted-fg">
              تراز تخمینی · رتبه حدودی {toFaDigits(value.rank)} — غیررسمی
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-fg">
            برای تخمین رتبه، حداقل ۳ آزمون و ۵ روز مطالعه ثبت کنید.
          </p>
        ),
        "/reports",
        !value?.enabled,
      );
    }
    case "messagesUnread":
      return shell(
        <div>
          <p className="font-sans text-3xl font-extrabold tabular-nums text-primary-deep">
            {toFaDigits(data.widgets.messagesUnread)}
          </p>
          <p className="mt-1 text-xs text-muted-fg">پیام خواندهنشده از پشتیبانی</p>
        </div>,
        "/messages",
      );
    case "tutorQuickAsk":
      return shell(
        <ul className="space-y-1.5">
          {data.widgets.tutorQuickAsk.suggestedPrompts.map((prompt) => (
            <li key={prompt}>
              <Link
                className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-soft/60"
                href={`/chat?prompt=${encodeURIComponent(prompt)}`}
              >
                <Sparkles
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-deep"
                  aria-hidden
                />
                {prompt}
              </Link>
            </li>
          ))}
        </ul>,
        "/chat",
        data.widgets.tutorQuickAsk.suggestedPrompts.length === 0,
      );
    default:
      return null;
  }
}
