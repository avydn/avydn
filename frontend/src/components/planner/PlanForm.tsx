"use client";

import { SUBJECTS } from "@/lib/auth/types";
import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import type { GeneratePlanInput } from "@/lib/planner/types";

const WEEKDAY_LABELS = ["شنبه", "یکشنبه", "دوشنبه", "سهشنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

export function weekDays(weekStart: string): string[] {
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
}

export function weekdayLabel(dayKey: string, weekStart: string): string {
  const index = weekDays(weekStart).indexOf(dayKey);
  return index >= 0 ? WEEKDAY_LABELS[index] : dayKey;
}

type PlanFormProps = {
  value: GeneratePlanInput;
  onChange: (value: GeneratePlanInput) => void;
  onSubmit: () => void;
  generating: boolean;
};

export function PlanForm({ value, onChange, onSubmit, generating }: PlanFormProps) {
  function toggleDay(day: number) {
    const daysOff = value.daysOff ?? [];
    onChange({
      ...value,
      daysOff: daysOff.includes(day)
        ? daysOff.filter((item) => item !== day)
        : [...daysOff, day].sort((a, b) => a - b),
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="flex flex-col gap-4"
    >
      <ShamsiDateField
        label="شروع هفته (شنبه)"
        value={value.weekStart ?? new Date().toISOString().slice(0, 10)}
        onChange={(weekStart) => onChange({ ...value, weekStart })}
        hint="هر هفته از شنبه آغاز می‌شود"
      />

      <label className="text-xs font-bold">
        ظرفیت مطالعه هر روز (دقیقه)
        <input
          type="number"
          min={30}
          max={480}
          step={15}
          value={value.dailyMinutes ?? 60}
          onChange={(event) =>
            onChange({ ...value, dailyMinutes: Number(event.target.value) })
          }
          className="field-control mt-1"
        />
      </label>

      <fieldset>
        <legend className="mb-2 text-xs font-bold">روز‌های تعطیل</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_LABELS.map((label, day) => {
            const active = (value.daysOff ?? []).includes(day);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => toggleDay(day)}
                className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                  active ? "border-primary bg-primary/10 text-primary-deep" : "border-border"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-bold">درس‌های مورد تمرکز</legend>
        <div className="flex flex-wrap gap-2">
          {SUBJECTS.slice(0, 10).map((subject) => {
            const active = (value.focusSubjects ?? []).includes(subject.id);
            return (
              <button
                key={subject.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    ...value,
                    focusSubjects: active
                      ? (value.focusSubjects ?? []).filter((id) => id !== subject.id)
                      : [...(value.focusSubjects ?? []), subject.id],
                  })
                }
                className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                  active ? "border-primary bg-primary/10 text-primary-deep" : "border-border"
                }`}
              >
                {subject.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex min-h-11 items-center gap-2 text-xs font-bold">
        <input
          type="checkbox"
          checked={value.preferences?.examSoon ?? false}
          onChange={(event) =>
            onChange({
              ...value,
              preferences: { ...value.preferences, examSoon: event.target.checked },
            })
          }
        />
        آزمون نزدیک است؛ مرور را در اولویت بگذار
      </label>

      <button
        type="submit"
        disabled={generating}
        className="btn-primary min-h-11 w-full disabled:opacity-60"
      >
        {generating ? "در حال ساخت پیشنهاد…" : "ساخت برنامه پیشنهادی"}
      </button>
    </form>
  );
}
