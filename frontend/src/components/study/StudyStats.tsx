"use client";

import { useState, type FormEvent } from "react";
import { Flame, Target, TrendingUp, Clock3 } from "lucide-react";
import { toFaDigits } from "@/lib/calendar/jalali";
import { getSubjectLabel } from "@/lib/curriculum";
import type { SubjectId } from "@/lib/auth/types";
import { formatFaShortDay, formatMinutes } from "@/lib/tasks/types";
import type { StudyStats as StudyStatsData } from "@/lib/study/types";
import {
  DashboardPanel,
  PanelHeader,
  StatCard,
} from "@/components/dashboard/ui";

export function StudyStats({
  stats,
  onTargetChange,
  savingTarget = false,
}: {
  stats: StudyStatsData;
  onTargetChange?: (minutes: number) => Promise<void>;
  savingTarget?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(stats.targetMinutes ?? 420));
  const [error, setError] = useState<string | null>(null);
  const maxMinutes = Math.max(1, ...stats.daily.map((day) => day.minutes));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const minutes = Number(draft);
    if (!Number.isInteger(minutes) || minutes < 60 || minutes > 10_080) {
      setError("هدف هفتگی باید بین ۶۰ تا ۱۰۰۸۰ دقیقه باشد.");
      return;
    }
    setError(null);
    try {
      await onTargetChange?.(minutes);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره هدف ناموفق بود. دوباره تلاش کنید.");
    }
  }

  return (
    <section className="mt-4">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="مطالعه امروز"
          value={stats.todayMinutes}
          suffix="دقیقه"
          icon={Clock3}
        />
        <StatCard
          label={`مطالعه ${stats.range === "week" ? "این هفته" : "این ماه"}`}
          value={stats.totalMinutes}
          suffix="دقیقه"
          icon={TrendingUp}
        />
        <StatCard label="زنجیره روز‌ها" value={stats.streakDays} icon={Flame} />
        <DashboardPanel padding="px-3.5 py-3" className="h-full">
          <div className="flex h-full items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 text-primary-deep">
              <Target className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-muted-fg">
                هدف هفتگی
              </p>
              {editing ? (
                <form onSubmit={(event) => void submit(event)} className="mt-1 flex gap-2">
                  <input
                    type="number"
                    className="field-control min-h-11 w-24"
                    min={60}
                    max={10080}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label="هدف هفتگی به دقیقه"
                    required
                  />
                  <button type="submit" className="btn-primary btn-compact" disabled={savingTarget}>
                    ذخیره
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-compact"
                    onClick={() => {
                      setEditing(false);
                      setError(null);
                    }}
                  >
                    لغو
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="cursor-pointer text-start"
                  onClick={() => {
                    setDraft(String(stats.targetMinutes ?? 420));
                    setEditing(true);
                  }}
                >
                  <p className="font-sans text-2xl font-bold leading-none tabular-nums text-primary-deep">
                    {stats.targetMinutes == null
                      ? "تنظیم نشده"
                      : toFaDigits(stats.targetMinutes)}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-muted-fg">
                    برای ویرایش کلیک کنید
                  </p>
                </button>
              )}
              {error ? (
                <p role="alert" className="mt-1 text-[11px] font-bold text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        </DashboardPanel>
      </ul>

      <div className="mt-3 grid gap-3 lg:grid-cols-12">
        <DashboardPanel delay={0.05} className="min-w-0 lg:col-span-7">
          <PanelHeader
            title="دقایق مطالعه"
            description={`${toFaDigits(stats.daily.length)} روز اخیر بر اساس زمان تهران`}
          />
          <div className="flex h-40 items-end gap-1 overflow-x-auto pb-1 sm:gap-2">
            {stats.daily.map((day) => (
              <div
                key={day.date}
                className="flex h-full min-w-8 flex-1 flex-col items-center justify-end gap-1"
                title={`${formatFaShortDay(day.date)} — ${formatMinutes(day.minutes)}`}
              >
                <span className="text-[10px] font-bold text-muted-fg">
                  {day.minutes > 0 ? toFaDigits(day.minutes) : ""}
                </span>
                <div
                  className="w-full rounded-t-md bg-primary/70"
                  style={{
                    height: `${Math.max(day.minutes > 0 ? 6 : 2, (day.minutes / maxMinutes) * 100)}%`,
                  }}
                  aria-hidden
                />
                <span className="whitespace-nowrap text-[10px] text-muted-fg">
                  {formatFaShortDay(day.date)}
                </span>
              </div>
            ))}
          </div>
        </DashboardPanel>

        <DashboardPanel delay={0.1} className="lg:col-span-5">
          <PanelHeader title="سهم درس‌ها" description="بر اساس دقایق ثبتشده" />
          {stats.bySubject.length === 0 ? (
            <p className="text-sm leading-6 text-muted-fg">
              با ثبت اولین جلسه، سهم درس‌ها نمایش داده می‌شود.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {stats.bySubject.map((item) => (
                <li key={item.subject}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold">
                      {getSubjectLabel(item.subject as SubjectId)}
                    </span>
                    <span className="text-xs text-muted-fg">
                      {formatMinutes(item.minutes)} · {toFaDigits(item.share)}٪
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-soft">
                    <div
                      className="h-full rounded-full bg-primary-deep"
                      style={{ width: `${Math.min(100, Math.max(0, item.share))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DashboardPanel>
      </div>
    </section>
  );
}
