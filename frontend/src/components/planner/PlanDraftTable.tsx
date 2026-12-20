"use client";

import { Plus, Trash2 } from "lucide-react";
import { SUBJECTS } from "@/lib/auth/types";
import { formatFaDate, toFaDigits } from "@/lib/calendar/jalali";
import type { PlanItemInput } from "@/lib/planner/types";
import { weekDays, weekdayLabel } from "@/lib/planner/week";

type PlanDraftTableProps = {
  items: PlanItemInput[];
  weekStart: string;
  dailyMinutes: number;
  onChange: (items: PlanItemInput[]) => void;
  /** Applied/archived plans are shown read-only: no field can be edited (#202). */
  readOnly?: boolean;
  /** Persian explanation shown above the table while read-only. */
  readOnlyMessage?: string | null;
};

export function PlanDraftTable({
  items,
  weekStart,
  dailyMinutes,
  onChange,
  readOnly = false,
  readOnlyMessage = null,
}: PlanDraftTableProps) {
  const days = weekDays(weekStart);

  function patch(index: number, next: Partial<PlanItemInput>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...next } : item)));
  }

  const totals = days.map((day) => ({
    day,
    minutes: items
      .filter((item) => item.day === day)
      .reduce((sum, item) => sum + item.durationMinutes, 0),
  }));

  function addItem() {
    const day = days.find((candidate) =>
      totals.every((total) => total.day !== candidate || total.minutes < dailyMinutes),
    ) ?? days[0];
    onChange([
      ...items,
      {
        day,
        subject: SUBJECTS[0]?.id ?? "math",
        title: "مرور تمرین‌ها",
        durationMinutes: 30,
        sortOrder: items.length,
      },
    ]);
  }

  return (
    <div className="space-y-4">
      {readOnly && readOnlyMessage ? (
        <p className="rounded-xl bg-soft/50 p-3 text-sm font-bold text-muted-fg">
          {readOnlyMessage}
        </p>
      ) : null}
      {days.map((day, dayIndex) => {
        const rows = items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item.day === day);
        const total = totals[dayIndex]?.minutes ?? 0;
        return (
          <section key={day} className="rounded-2xl border border-border/70 p-3">
            <header className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                {weekdayLabel(day, weekStart)}
                <span className="me-2 text-xs font-medium text-muted-fg">
                  {formatFaDate(day)}
                </span>
              </h3>
              <span
                className={`text-xs font-bold ${total > dailyMinutes ? "text-danger" : "text-muted-fg"}`}
              >
                {toFaDigits(total)} / {toFaDigits(dailyMinutes)} دقیقه
                {total > dailyMinutes ? " — بیش از ظرفیت" : ""}
              </span>
            </header>
            <ul className="space-y-2">
              {rows.map(({ item, index }) => (
                <li key={item.id ?? `new-${index}`} className="grid gap-2 sm:grid-cols-[1fr_7rem_6rem_2.5rem]">
                  <input
                    aria-label="عنوان آیتم"
                    value={item.title}
                    disabled={readOnly}
                    onChange={(event) => patch(index, { title: event.target.value })}
                    className="field-control"
                    maxLength={120}
                  />
                  <select
                    aria-label="درس"
                    value={item.subject}
                    disabled={readOnly}
                    onChange={(event) => patch(index, { subject: event.target.value })}
                    className="field-control"
                  >
                    {SUBJECTS.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.label}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="مدت به دقیقه"
                    type="number"
                    min={5}
                    max={480}
                    value={item.durationMinutes}
                    disabled={readOnly}
                    onChange={(event) =>
                      patch(index, { durationMinutes: Number(event.target.value) })
                    }
                    className="field-control"
                  />
                  {readOnly ? null : (
                    <button
                      type="button"
                      aria-label="حذف آیتم"
                      onClick={() => onChange(items.filter((_, i) => i !== index))}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {readOnly ? null : (
        <button
          type="button"
          onClick={addItem}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold"
        >
          <Plus className="h-4 w-4" aria-hidden /> افزودن آیتم
        </button>
      )}
    </div>
  );
}
