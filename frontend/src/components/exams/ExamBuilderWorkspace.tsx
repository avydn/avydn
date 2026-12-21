"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import {
  createExam,
  generateExam,
  listQuestionBank,
  listQuestionTopics,
} from "@/lib/api/exams";
import { GRADES, SUBJECTS, getSubjectLabel } from "@/lib/curriculum";
import { toFaDigits } from "@/lib/calendar/jalali";
import { childOptionLabel, loadChildren } from "@/lib/exams/child-picker";
import type { User } from "@/lib/auth/types";
import { FormError, SubmitButton, TextInput, Field } from "@/components/auth/FormFields";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import {
  DIFFICULTY_LABELS,
  ExamError,
  TYPE_LABELS,
  VISIBILITY_LABELS,
  canManageQuestionBank,
  type QuestionBankItem,
  type QuestionDifficulty,
  type QuestionType,
} from "@/lib/exams/types";

type Mode = "generate" | "pick";

const DIFFICULTIES: QuestionDifficulty[] = [
  "easy",
  "medium",
  "hard",
  "konkoor",
];

type ChildrenFieldProps = {
  childOptions: User[];
  studentId: string;
  onStudentChange: (studentId: string) => void;
  error: string | null;
  onRetry: () => void;
};

/**
 * Parent's child selector plus the load error (#253): the error is wired to the
 * select through `Field` (`aria-invalid`/`aria-errormessage`) and the retry
 * button re-runs the same load instead of leaving the parent with an empty
 * selector and no message.
 */
export function ChildrenField({
  childOptions,
  studentId,
  onStudentChange,
  error,
  onRetry,
}: ChildrenFieldProps) {
  return (
    <div>
      <Field label="فرزند" error={error ?? undefined}>
        <select
          className="field-control"
          value={studentId}
          onChange={(e) => onStudentChange(e.target.value)}
          required
        >
          {childOptions.map((child) => (
            <option key={child.id} value={child.id}>
              {childOptionLabel(child)}
            </option>
          ))}
        </select>
      </Field>
      {error ? (
        <button
          type="button"
          className="btn-secondary btn-compact mt-2"
          onClick={onRetry}
        >
          تلاش دوباره
        </button>
      ) : null}
    </div>
  );
}

export function ExamBuilderWorkspace() {
  const { user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("generate");
  const [children, setChildren] = useState<User[]>([]);
  const [childrenError, setChildrenError] = useState<string | null>(null);
  const [childrenReloadKey, setChildrenReloadKey] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [title, setTitle] = useState("آزمون جدید");
  const [grade, setGrade] = useState<number>(user?.profile.grade ?? 9);
  const [subject, setSubject] = useState<string>("math");
  const [topic, setTopic] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<QuestionDifficulty | "">("");
  const [types, setTypes] = useState<QuestionType[]>(["multiple_choice"]);
  const [count, setCount] = useState(10);
  const [bank, setBank] = useState<QuestionBankItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loadingBank, setLoadingBank] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isParent = user?.role === "parent";
  const canSeeKey = canManageQuestionBank(user?.role);

  useEffect(() => {
    if (!user || user.role !== "parent") return;
    let cancelled = false;
    void loadChildren(fetchMyChildren, {
      onChildren: (next) => {
        setChildren(next);
        setStudentId(next[0]?.id ?? "");
        setChildrenError(null);
      },
      onError: setChildrenError,
      isCancelled: () => cancelled,
    });
    return () => {
      cancelled = true;
    };
  }, [user, childrenReloadKey]);

  useEffect(() => {
    let cancelled = false;
    void listQuestionTopics({ grade, subject })
      .then((next) => {
        if (!cancelled) setTopics(next);
      })
      .catch(() => {
        if (!cancelled) setTopics([]);
      });
    return () => {
      cancelled = true;
    };
  }, [grade, subject]);

  useEffect(() => {
    if (mode !== "pick") return;
    let cancelled = false;
    (async () => {
      setLoadingBank(true);
      try {
        const result = await listQuestionBank({
          grade,
          subject,
          topic: topic || undefined,
          difficulty: difficulty || undefined,
          pageSize: 50,
        });
        if (!cancelled) setBank(result.items);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError
              ? err.message
              : "بارگذاری بانک سوال ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoadingBank(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, grade, subject, topic, difficulty]);

  const subjectOptions = useMemo(() => SUBJECTS, []);

  function toggleType(type: QuestionType) {
    setTypes((prev) =>
      prev.includes(type)
        ? prev.filter((item) => item !== type)
        : [...prev, type],
    );
  }

  function toggleQuestion(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isParent && !studentId) {
      setError("ابتدا یک فرزند متصل انتخاب کنید.");
      return;
    }
    setSubmitting(true);
    try {
      const common = {
        title,
        grade,
        subject,
        topic: topic || null,
        difficulty: difficulty || null,
        studentId: isParent ? studentId : undefined,
        includeAnswerKey: canSeeKey,
      };
      const exam =
        mode === "generate"
          ? await generateExam({
              ...common,
              types: types.length > 0 ? types : undefined,
              count,
            })
          : await createExam({
              ...common,
              questionIds: [...selected],
            });
      router.replace(`/exams/${exam.id}`);
    } catch (err) {
      setError(err instanceof ExamError ? err.message : "ساخت آزمون ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="آزمون‌ساز"
        title="ساخت آزمون جدید"
        description="سوالات را از بانک فیلتر کنید یا به‌صورت خودکار تولید کنید."
      />

      <form onSubmit={onSubmit} className="mt-4 grid gap-4">
        <FormError message={error} />

        <DashboardPanel>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "generate", label: "تولید خودکار" },
                { id: "pick", label: "انتخاب از بانک" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${
                  mode === item.id
                    ? "border-primary bg-soft text-primary-strong"
                    : "border-border text-muted-fg"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {isParent ? (
              <ChildrenField
                childOptions={children}
                studentId={studentId}
                onStudentChange={setStudentId}
                error={childrenError}
                onRetry={() => {
                  setChildrenError(null);
                  setChildrenReloadKey((key) => key + 1);
                }}
              />
            ) : null}

            <Field label="عنوان آزمون">
              <TextInput
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
              />
            </Field>

            <Field label="پایه">
              <select
                className="field-control"
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
              >
                {GRADES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="درس">
              <select
                className="field-control"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setTopic("");
                }}
              >
                {subjectOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="مبحث">
              <select
                className="field-control"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="">همه مباحث</option>
                {topics.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="سطح دشواری">
              <select
                className="field-control"
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as QuestionDifficulty | "")
                }
              >
                <option value="">همه سطوح</option>
                {DIFFICULTIES.map((item) => (
                  <option key={item} value={item}>
                    {DIFFICULTY_LABELS[item]}
                  </option>
                ))}
              </select>
            </Field>

            {mode === "generate" ? (
              <>
                <Field label="تعداد سوال">
                  <TextInput
                    type="number"
                    min={1}
                    max={50}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    required
                  />
                </Field>
                <div className="sm:col-span-2">
                  <p className="mb-1.5 text-sm font-semibold">نوع سوال</p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(TYPE_LABELS) as QuestionType[]).map((type) => {
                      const selectedType = types.includes(type);
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => toggleType(type)}
                          className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${
                            selectedType
                              ? "border-primary bg-soft text-primary-strong"
                              : "border-border text-muted-fg"
                          }`}
                        >
                          {TYPE_LABELS[type]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </DashboardPanel>

        {mode === "pick" ? (
          <DashboardPanel>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">
                بانک سوال · {getSubjectLabel(subject as never)}
              </h2>
              <span className="text-xs font-bold text-muted-fg">
                {toFaDigits(selected.size)} انتخاب‌شده
              </span>
            </div>
            {loadingBank ? (
              <p className="mt-3 text-sm text-muted-fg">در حال بارگذاری بانک…</p>
            ) : bank.length === 0 ? (
              <p className="mt-3 text-sm text-muted-fg">
                سوالی با این فیلتر پیدا نشد.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {bank.map((item) => {
                  const checked = selected.has(item.id);
                  return (
                    <li key={item.id}>
                      <label
                        className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3 ${
                          checked
                            ? "border-primary bg-soft/60"
                            : "border-border bg-surface"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={checked}
                          onChange={() => toggleQuestion(item.id)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-muted-fg">
                            {TYPE_LABELS[item.type]} ·{" "}
                            {DIFFICULTY_LABELS[item.difficulty]} · {item.topic}
                            {canSeeKey && item.visibility
                              ? ` · ${VISIBILITY_LABELS[item.visibility]}`
                              : ""}
                          </p>
                          <p className="mt-1 text-sm leading-7">{item.stem}</p>
                          {item.choices ? (
                            <ul className="mt-2 space-y-1 text-sm text-muted-fg">
                              {item.choices.map((choice) => (
                                <li key={choice.key}>
                                  {choice.key}) {choice.text}
                                  {canSeeKey && item.correctKey === choice.key
                                    ? " ✓"
                                    : ""}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </DashboardPanel>
        ) : null}

        <SubmitButton loading={submitting}>
          {mode === "generate" ? "تولید آزمون" : "ثبت آزمون انتخاب‌شده"}
        </SubmitButton>
      </form>
    </DashboardPage>
  );
}
