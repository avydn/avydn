"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/a11y/focus-trap";
import { Field, FormError, TextInput } from "@/components/auth/FormFields";
import { hasFieldErrors, taskFieldErrors } from "@/lib/forms/validation";
import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import { SUBJECTS, getSubjectsForGrade, type SubjectId } from "@/lib/auth/types";
import type { User } from "@/lib/auth/types";
import {
  EFFORT_OPTIONS,
  formatMinutes,
  KIND_LABELS,
  PRIORITY_LABELS,
  type CreateTaskInput,
  type Task,
  type TaskKind,
  type TaskPriority,
} from "@/lib/tasks/types";

type TaskFormProps = {
  user: User;
  child?: User | null;
  initial?: Task | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateTaskInput) => Promise<void>;
};

const KINDS: TaskKind[] = ["study", "homework", "exam"];
const PRIORITIES: TaskPriority[] = ["urgent", "important", "normal"];
const EFFORT_VALUES: readonly number[] = EFFORT_OPTIONS;

function tehranToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function TaskForm({
  user,
  child,
  initial,
  submitting,
  error,
  onClose,
  onSubmit,
}: TaskFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [subject, setSubject] = useState(
    initial?.subject ??
      (user.role === "parent"
        ? (child?.profile.subjects[0] ?? "")
        : (user.profile.subjects[0] ?? "")),
  );
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? tehranToday());
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    String(initial?.estimatedMinutes ?? 30),
  );
  const [priority, setPriority] = useState<TaskPriority>(
    initial?.priority ?? "normal",
  );
  const [kind, setKind] = useState<TaskKind>(initial?.kind ?? "study");
  const [attempted, setAttempted] = useState(false);

  const fieldErrors = taskFieldErrors({ title, subject });
  const visibleErrors = attempted ? fieldErrors : {};

  // Planner tasks can carry any duration (5-480 min), so a fixed preset list
  // would show the first option while the state still holds the real value
  // (#255). Keep the presets, but always include the current duration.
  const effortOptions = useMemo(() => {
    const minutes = Number(estimatedMinutes);
    if (!Number.isFinite(minutes) || EFFORT_VALUES.includes(minutes)) {
      return [...EFFORT_OPTIONS];
    }
    return [minutes, ...EFFORT_OPTIONS].sort((a, b) => a - b);
  }, [estimatedMinutes]);

  const subjects = useMemo(() => {
    const source = user.role === "parent" ? child : user;
    const grade = source?.profile.grade;
    const track = source?.profile.track;
    const ids = grade
      ? getSubjectsForGrade(grade, track)
      : source?.profile.subjects ?? [];
    const selected = ids.length > 0 ? ids : SUBJECTS.map((item) => item.id);
    return SUBJECTS.filter((item) => selected.includes(item.id as SubjectId));
  }, [user, child]);

  useFocusTrap(formRef, { onEscape: onClose });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (hasFieldErrors(fieldErrors)) return;
    const minutes = Number(estimatedMinutes);
    await onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      subject,
      dueDate,
      estimatedMinutes: minutes,
      priority,
      kind,
      studentId: user.role === "parent" ? child?.id : undefined,
    });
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
        ref={formRef}
        onSubmit={(event) => void handleSubmit(event)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        noValidate
        tabIndex={-1}
        className="relative z-[1] max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] border border-border bg-surface p-5 shadow-[var(--shadow-lift)] outline-none sm:rounded-[1.75rem] sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-primary-deep">میز کار</p>
            <h2 id={titleId} className="text-lg font-extrabold">
              {initial ? "ویرایش تسک" : "تسک جدید"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border text-muted-fg"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <Field label="عنوان" error={visibleErrors.title}>
            <TextInput
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="مثلاً مرور فصل تابع"
              required
              maxLength={120}
            />
          </Field>

          <Field label="توضیحات" hint="اختیاری">
            <textarea
              className="field-control min-h-24"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="جزئیات مطالعه یا صفحه کتاب"
              maxLength={2000}
            />
          </Field>

          <Field label="درس مرتبط" error={visibleErrors.subject}>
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

          <ShamsiDateField
            label="تاریخ سررسید"
            value={dueDate}
            onChange={setDueDate}
          />

          <Field label="مدت مطالعه">
            <select
              className="field-control"
              value={estimatedMinutes}
              onChange={(event) => setEstimatedMinutes(event.target.value)}
            >
              {effortOptions.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatMinutes(minutes)}
                </option>
              ))}
            </select>
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">اولویت</legend>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={priority === item}
                  onClick={() => setPriority(item)}
                  className={`min-h-11 cursor-pointer rounded-xl border text-sm font-bold transition ${
                    priority === item
                      ? "border-primary bg-soft text-primary-strong"
                      : "border-border bg-surface text-muted-fg hover:border-primary/40"
                  }`}
                >
                  {PRIORITY_LABELS[item]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">نوع</legend>
            <div className="grid grid-cols-3 gap-2">
              {KINDS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={kind === item}
                  onClick={() => setKind(item)}
                  className={`min-h-11 cursor-pointer rounded-xl border text-sm font-bold transition ${
                    kind === item
                      ? "border-primary bg-soft text-primary-strong"
                      : "border-border bg-surface text-muted-fg hover:border-primary/40"
                  }`}
                >
                  {KIND_LABELS[item]}
                </button>
              ))}
            </div>
          </fieldset>

          <FormError message={error} />

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? "در حال ذخیره…" : initial ? "ذخیره تغییرات" : "ثبت تسک"}
          </button>
        </div>
      </form>
    </div>
  );
}
