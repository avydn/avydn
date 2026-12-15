"use client";

import { useMemo, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Field, FormError, TextInput } from "@/components/auth/FormFields";
import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import { SUBJECTS, type SubjectId, type User } from "@/lib/auth/types";
import { getSubjectLabel } from "@/lib/curriculum";
import type { Task } from "@/lib/tasks/types";
import {
  STUDY_API_SOURCES,
  FOCUS_LABELS,
  type CreateStudySessionInput,
  type StudyApiSource,
  type StudySession,
} from "@/lib/study/types";
import {
  isoToTehranParts,
  tehranDateTimeToIso,
  tehranTodayKey,
} from "@/lib/study/time";

export type SessionPrefill = Omit<Partial<CreateStudySessionInput>, "subject"> & {
  subject?: string;
};

const SOURCE_LABELS: Record<StudyApiSource, string> = {
  manual: "دستی",
  timer: "زمانسنج",
  pomodoro: "پومودورو",
};

function prefillFromSession(session: StudySession): SessionPrefill {
  return {
    subject: session.subject,
    topic: session.topic ?? "",
    taskId: session.taskId ?? null,
    startedAt: session.startedAt,
    endedAt: session.endedAt ?? null,
    durationMinutes: session.durationMinutes,
    focusScore: session.focusScore ?? null,
    source: session.source === "task" ? "manual" : session.source,
    note: session.note ?? "",
  };
}

export { prefillFromSession };

type SessionFormProps = {
  user: User;
  tasks: Task[];
  initial?: SessionPrefill | StudySession | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateStudySessionInput) => Promise<void>;
};

export function SessionForm({
  user,
  tasks,
  initial,
  submitting,
  error,
  onClose,
  onSubmit,
}: SessionFormProps) {
  const source =
    initial && "startedAt" in initial && "durationMinutes" in initial
      ? (initial as SessionPrefill)
      : initial
        ? prefillFromSession(initial as StudySession)
        : null;
  const startParts = source?.startedAt
    ? isoToTehranParts(source.startedAt)
    : null;
  const editing = Boolean(initial && "id" in initial);

  const [subject, setSubject] = useState(
    source?.subject ?? user.profile.subjects[0] ?? "",
  );
  const [topic, setTopic] = useState(source?.topic ?? "");
  const [taskId, setTaskId] = useState(source?.taskId ?? "");
  const [dayKey, setDayKey] = useState(
    startParts?.dayKey ?? tehranTodayKey(),
  );
  const [startTime, setStartTime] = useState(startParts?.time ?? "08:00");
  const [mode, setMode] = useState<"duration" | "end">(
    source?.endedAt ? "end" : "duration",
  );
  const [durationMinutes, setDurationMinutes] = useState(
    String(source?.durationMinutes ?? 30),
  );
  const [endTime, setEndTime] = useState(
    source?.endedAt ? isoToTehranParts(source.endedAt).time : "09:00",
  );
  const [focusScore, setFocusScore] = useState(
    String(source?.focusScore ?? ""),
  );
  const [sourceKind, setSourceKind] = useState<StudyApiSource>(
    source?.source ?? "manual",
  );
  const [note, setNote] = useState(source?.note ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const subjects = useMemo(() => {
    const allowed = user.profile.subjects;
    const ids = allowed.length > 0 ? allowed : SUBJECTS.map((item) => item.id);
    return SUBJECTS.filter((item) => ids.includes(item.id as SubjectId));
  }, [user.profile.subjects]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    const startedAt = tehranDateTimeToIso(dayKey, startTime);
    const input: CreateStudySessionInput = {
      subject,
      topic: topic.trim() || null,
      taskId: taskId || null,
      startedAt,
      source: sourceKind,
      focusScore: focusScore ? Number(focusScore) : null,
      note: note.trim() || null,
    };
    if (mode === "duration") {
      input.durationMinutes = Number(durationMinutes);
    } else {
      if (endTime <= startTime) {
        setLocalError("زمان پایان باید بعد از زمان شروع باشد.");
        return;
      }
      input.endedAt = tehranDateTimeToIso(dayKey, endTime);
    }
    await onSubmit(input);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-night/40 backdrop-blur-[3px]"
        aria-label="بستن"
        onClick={onClose}
      />
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="relative z-[1] max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] border border-border bg-surface p-5 shadow-[var(--shadow-lift)] sm:rounded-[1.75rem] sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-primary-deep">مطالعه</p>
            <h2 className="text-lg font-extrabold">
              {editing ? "ویرایش جلسه" : "ثبت جلسه مطالعه"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl border border-border text-muted-fg"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <Field label="درس">
            <select
              className="field-control"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              required
            >
              <option value="">انتخاب درس</option>
              {subjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="موضوع" hint="اختیاری">
            <TextInput
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="مثلاً معادله درجه دو"
              maxLength={120}
            />
          </Field>

          <ShamsiDateField
            label="تاریخ مطالعه"
            value={dayKey}
            onChange={setDayKey}
          />

          <div className="grid grid-cols-2 gap-2">
            <Field label="شروع">
              <input
                type="time"
                className="field-control"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                required
              />
            </Field>
            <Field label="منبع ثبت">
              <select
                className="field-control"
                value={sourceKind}
                onChange={(event) =>
                  setSourceKind(event.target.value as StudyApiSource)
                }
              >
                {STUDY_API_SOURCES.map((item) => (
                  <option key={item} value={item}>
                    {SOURCE_LABELS[item]}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">مدت مطالعه</legend>
            <div className="inline-flex rounded-xl border border-border bg-surface p-1">
              <button
                type="button"
                onClick={() => setMode("duration")}
                className={`min-h-10 cursor-pointer rounded-lg px-3 text-sm font-bold ${mode === "duration" ? "bg-soft text-primary-deep" : "text-muted-fg"}`}
              >
                به دقیقه
              </button>
              <button
                type="button"
                onClick={() => setMode("end")}
                className={`min-h-10 cursor-pointer rounded-lg px-3 text-sm font-bold ${mode === "end" ? "bg-soft text-primary-deep" : "text-muted-fg"}`}
              >
                زمان پایان
              </button>
            </div>
            {mode === "duration" ? (
              <label className="mt-2 block">
                <span className="mb-1 block text-[11px] font-semibold text-muted-fg">
                  دقیقه (۱ تا ۱۴۴۰)
                </span>
                <input
                  type="number"
                  className="field-control"
                  min={1}
                  max={1440}
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(event.target.value)}
                  required
                />
              </label>
            ) : (
              <label className="mt-2 block">
                <span className="mb-1 block text-[11px] font-semibold text-muted-fg">
                  پایان (همان روز)
                </span>
                <input
                  type="time"
                  className="field-control"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                  required
                />
              </label>
            )}
          </fieldset>

          <div className="grid grid-cols-2 gap-2">
            <Field label="تمرکز" hint="اختیاری">
              <select
                className="field-control"
                value={focusScore}
                onChange={(event) => setFocusScore(event.target.value)}
              >
                <option value="">انتخاب نشده</option>
                {[1, 2, 3, 4, 5].map((score) => (
                  <option key={score} value={score}>
                    {FOCUS_LABELS[score]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="تسک مرتبط" hint="اختیاری">
              <select
                className="field-control"
                value={taskId}
                onChange={(event) => setTaskId(event.target.value)}
              >
                <option value="">بدون تسک</option>
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} ({getSubjectLabel(task.subject as SubjectId)})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="یادداشت" hint="اختیاری">
            <textarea
              className="field-control min-h-20"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              placeholder="صفحه کتاب، تمرین انجامشده…"
            />
          </Field>

          <FormError message={localError ?? error} />

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting
              ? "در حال ذخیره…"
              : editing
                ? "ذخیره تغییرات"
                : "ثبت جلسه"}
          </button>
        </div>
      </form>
    </div>
  );
}
