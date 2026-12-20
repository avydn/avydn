"use client";

import { useMemo } from "react";
import { X } from "lucide-react";
import type { User } from "@/lib/auth/types";
import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import {
  plannerSubjectSections,
  selectedSubjectChips,
  toggleFocusSubject,
} from "@/lib/planner/subject-options";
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
  user?: User | null;
};

export function PlanForm({ value, onChange, onSubmit, generating, user }: PlanFormProps) {
  const grade = user?.profile.grade;
  const track = user?.profile.track;
  const subjectSections = useMemo(
    () => plannerSubjectSections(grade, track),
    [grade, track],
  );
  const selectedSubjects = selectedSubjectChips(value.focusSubjects);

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

      <fieldset className="min-w-0">
        <legend className="mb-2 text-xs font-bold">درس‌های مورد تمرکز</legend>
        {selectedSubjects.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {selectedSubjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                aria-label={`حذف ${subject.label} از درس‌های انتخابی`}
                onClick={() =>
                  onChange({
                    ...value,
                    focusSubjects: toggleFocusSubject(value.focusSubjects, subject.id),
                  })
                }
                className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-primary bg-primary/10 px-3 text-xs font-bold text-primary-deep"
              >
                <span className="min-w-0 break-words text-start">{subject.label}</span>
                <X aria-hidden className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
          </div>
        ) : null}
        <div className="max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-border/60 p-2">
          {subjectSections.map((section) => (
            <div
              key={section.key}
              role="group"
              aria-label={section.label}
              className="mb-2 last:mb-0"
            >
              <p className="mb-1.5 px-1 text-[11px] font-bold text-muted-fg">
                {section.label}
              </p>
              <div className="flex flex-wrap gap-2">
                {section.subjects.map((subject) => {
                  const active = (value.focusSubjects ?? []).includes(subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({
                          ...value,
                          focusSubjects: toggleFocusSubject(
                            value.focusSubjects,
                            subject.id,
                          ),
                        })
                      }
                      className={`min-h-11 max-w-full whitespace-normal break-words rounded-xl border px-3 text-start text-xs font-bold leading-5 ${
                        active
                          ? "border-primary bg-primary/10 text-primary-deep"
                          : "border-border"
                      }`}
                    >
                      {subject.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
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
