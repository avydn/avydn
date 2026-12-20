"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import {
  createQuestion,
  deleteQuestion,
  getQuestion,
  updateQuestion,
} from "@/lib/api/exams";
import { GRADES, SUBJECTS } from "@/lib/curriculum";
import {
  Field,
  FormError,
  SubmitButton,
  TextInput,
} from "@/components/auth/FormFields";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DIFFICULTY_LABELS,
  ExamError,
  TYPE_LABELS,
  canManageQuestionBank,
  canWriteOfficialCatalog,
  type QuestionChoice,
  type QuestionDifficulty,
  type QuestionType,
  type QuestionVisibility,
} from "@/lib/exams/types";
import { resolveMultipleChoiceSelection } from "@/lib/exams/question-payload";

const CHOICE_KEYS = ["a", "b", "c", "d", "e", "f"] as const;

const emptyChoices = (): QuestionChoice[] =>
  CHOICE_KEYS.slice(0, 4).map((key) => ({ key, text: "" }));

type FormState = {
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices: QuestionChoice[];
  correctKey: string;
  essayRubric: string;
  source: string;
  year: string;
  visibility: QuestionVisibility;
  isActive: boolean;
};

function defaultForm(): FormState {
  return {
    type: "multiple_choice",
    difficulty: "medium",
    grade: 9,
    subject: "math",
    topic: "",
    stem: "",
    choices: emptyChoices(),
    correctKey: "a",
    essayRubric: "",
    source: "authored",
    year: "",
    visibility: "private",
    isActive: true,
  };
}

export function QuestionEditorWorkspace({
  questionId,
}: {
  questionId?: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<FormState>(defaultForm);
  const [loading, setLoading] = useState(Boolean(questionId));
  const [ready, setReady] = useState(!questionId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingQuestion, setDeletingQuestion] = useState(false);
  const [canEdit, setCanEdit] = useState(!questionId);

  const allowed = canManageQuestionBank(user?.role);
  const catalogOk = canWriteOfficialCatalog(user?.role);
  const visibilityLocked =
    Boolean(questionId) &&
    form.visibility === "catalog" &&
    user?.role !== "platform_admin";

  const visibilityOptions = useMemo(() => {
    if (visibilityLocked) {
      return [
        {
          id: "catalog" as const,
          label: "بانک رسمی",
          hint: "خروج از بانک رسمی مجاز نیست. برای پنهان‌کردن، سوال را غیرفعال کنید.",
        },
      ];
    }
    const options: Array<{ id: QuestionVisibility; label: string; hint: string }> = [
      {
        id: "private",
        label: "فقط خودم",
        hint: "فقط شما در آزمون‌ساز و این پنل می‌بینید.",
      },
      {
        id: "shared",
        label: "اشتراک با معلمان",
        hint: "معلم‌ها و مدیران دیگر هم می‌توانند در آزمون استفاده کنند.",
      },
    ];
    if (catalogOk || form.visibility === "catalog") {
      options.push({
        id: "catalog",
        label: "بانک رسمی",
        hint: "برای همهٔ نقش‌ها در ساخت آزمون دیده می‌شود (دانش‌آموز بدون جواب).",
      });
    }
    return options;
  }, [catalogOk, form.visibility, visibilityLocked]);

  useEffect(() => {
    if (user && !allowed) router.replace("/home");
  }, [user, allowed, router]);

  useEffect(() => {
    if (!questionId || !user || !allowed) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setReady(false);
      try {
        const item = await getQuestion(questionId);
        if (cancelled) return;
        setCanEdit(item.canEdit);
        setReady(true);
        setForm({
          type: item.type,
          difficulty: item.difficulty,
          grade: item.grade,
          subject: item.subject,
          topic: item.topic,
          stem: item.stem,
          choices: item.choices?.length ? item.choices : emptyChoices(),
          correctKey: item.correctKey ?? "a",
          essayRubric: item.essayRubric ?? "",
          source: item.source,
          year: item.year != null ? String(item.year) : "",
          visibility: item.visibility,
          isActive: item.isActive,
        });
      } catch (err) {
        if (!cancelled) {
          setCanEdit(false);
          setReady(false);
          setError(
            err instanceof ExamError ? err.message : "بارگذاری سوال ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [questionId, user, allowed]);

  function patch<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateChoice(index: number, text: string) {
    setForm((prev) => {
      const choices = prev.choices.map((choice, i) =>
        i === index ? { ...choice, text } : choice,
      );
      return { ...prev, choices };
    });
  }

  function addChoice() {
    setForm((prev) => {
      const nextKey = CHOICE_KEYS[prev.choices.length];
      if (!nextKey) return prev;
      return {
        ...prev,
        choices: [...prev.choices, { key: nextKey, text: "" }],
      };
    });
  }

  function removeChoice() {
    setForm((prev) => {
      if (prev.choices.length <= 2) return prev;
      const choices = prev.choices.slice(0, -1);
      const correctKey = choices.some((c) => c.key === prev.correctKey)
        ? prev.correctKey
        : choices[0]!.key;
      return { ...prev, choices, correctKey };
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || (questionId && !ready)) return;
    if (
      form.type === "multiple_choice" &&
      form.choices.filter((choice) => choice.text.trim()).length < 2
    ) {
      setError("حداقل دو گزینه با متن لازم است.");
      return;
    }
    let multipleChoice: { choices: QuestionChoice[]; correctKey: string } | null =
      null;
    if (form.type === "multiple_choice") {
      const selection = resolveMultipleChoiceSelection(
        form.choices,
        form.correctKey,
      );
      if (!selection.ok) {
        setError(selection.error);
        return;
      }
      multipleChoice = {
        choices: selection.choices,
        correctKey: selection.correctKey,
      };
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        type: form.type,
        difficulty: form.difficulty,
        grade: form.grade,
        subject: form.subject,
        topic: form.topic,
        stem: form.stem,
        source: form.source || "authored",
        year: form.year ? Number(form.year) : null,
        visibility: form.visibility,
        isActive: form.isActive,
        ...(multipleChoice
          ? {
              choices: multipleChoice.choices,
              correctKey: multipleChoice.correctKey,
              essayRubric: null,
            }
          : {
              choices: null,
              correctKey: null,
              essayRubric: form.essayRubric || null,
            }),
      };
      if (questionId) {
        await updateQuestion(questionId, payload);
      } else {
        await createQuestion(payload);
      }
      router.replace("/question-bank");
    } catch (err) {
      setError(err instanceof ExamError ? err.message : "ثبت سوال ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  function requestDelete() {
    if (!questionId || !canEdit) return;
    setConfirmDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!questionId || !canEdit || deletingQuestion) return;
    setDeletingQuestion(true);
    setError(null);
    try {
      await deleteQuestion(questionId);
      setConfirmDeleteOpen(false);
      router.replace("/question-bank");
    } catch (err) {
      setError(err instanceof ExamError ? err.message : "حذف سوال ناموفق بود. دوباره تلاش کنید.");
      setConfirmDeleteOpen(false);
    } finally {
      setDeletingQuestion(false);
    }
  }

  if (!user || !allowed) return null;

  const stemPreview = form.stem.trim();
  const deleteDescription = stemPreview
    ? `سوال «${stemPreview.length > 80 ? `${stemPreview.slice(0, 80)}…` : stemPreview}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
    : "این سوال حذف شود؟ این عمل برگشت‌پذیر نیست.";

  return (
    <DashboardPage>
      <PageHero
        kicker="بانک سوال"
        title={questionId ? (canEdit ? "ویرایش سوال" : "مشاهده سوال") : "سوال جدید"}
        description={
          canEdit
            ? "دسترسی را آگاهانه انتخاب کنید؛ پیش‌فرض فقط برای خودتان است."
            : "این سوال را نمی‌توانید ویرایش کنید؛ فقط مشاهده مجاز است."
        }
        action={
          <Link
            href="/question-bank"
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold"
          >
            بازگشت به بانک
          </Link>
        }
      />

      {loading ? (
        <DashboardPanel className="mt-4">
          <p className="text-sm text-muted-fg">در حال بارگذاری…</p>
        </DashboardPanel>
      ) : questionId && !ready ? (
        <div className="mt-4">
          <FormError message={error} />
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-4 grid gap-4">
          <FormError message={error} />

          <DashboardPanel>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="نوع سوال">
                <select
                  className="field-control"
                  value={form.type}
                  disabled={!canEdit}
                  onChange={(e) => patch("type", e.target.value as QuestionType)}
                >
                  {(Object.keys(TYPE_LABELS) as QuestionType[]).map((item) => (
                    <option key={item} value={item}>
                      {TYPE_LABELS[item]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="سطح دشواری">
                <select
                  className="field-control"
                  value={form.difficulty}
                  disabled={!canEdit}
                  onChange={(e) =>
                    patch("difficulty", e.target.value as QuestionDifficulty)
                  }
                >
                  {(Object.keys(DIFFICULTY_LABELS) as QuestionDifficulty[]).map(
                    (item) => (
                      <option key={item} value={item}>
                        {DIFFICULTY_LABELS[item]}
                      </option>
                    ),
                  )}
                </select>
              </Field>
              <Field label="پایه">
                <select
                  className="field-control"
                  value={form.grade}
                  disabled={!canEdit}
                  onChange={(e) => patch("grade", Number(e.target.value))}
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
                  value={form.subject}
                  disabled={!canEdit}
                  onChange={(e) => patch("subject", e.target.value)}
                >
                  {SUBJECTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="مبحث">
                <TextInput
                  value={form.topic}
                  disabled={!canEdit}
                  onChange={(e) => patch("topic", e.target.value)}
                  required
                />
              </Field>
              <Field label="منبع">
                <TextInput
                  value={form.source}
                  disabled={!canEdit}
                  onChange={(e) => patch("source", e.target.value)}
                  placeholder="authored"
                />
              </Field>
              <Field label="سال منبع (اختیاری)">
                <TextInput
                  type="number"
                  min={1300}
                  max={1500}
                  value={form.year}
                  disabled={!canEdit}
                  onChange={(e) => patch("year", e.target.value)}
                />
              </Field>
              {questionId ? (
                <label className="flex min-h-11 items-end gap-2 pb-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    disabled={!canEdit}
                    onChange={(e) => patch("isActive", e.target.checked)}
                  />
                  سوال فعال است
                </label>
              ) : null}
            </div>

            <Field label="صورت سوال">
              <textarea
                className="field-control mt-1.5 min-h-28"
                value={form.stem}
                disabled={!canEdit}
                onChange={(e) => patch("stem", e.target.value)}
                required
                minLength={8}
              />
            </Field>
          </DashboardPanel>

          {form.type === "multiple_choice" ? (
            <DashboardPanel>
              <fieldset>
                <legend className="font-extrabold">گزینه‌ها و پاسخ صحیح</legend>
                <ul className="mt-3 space-y-2">
                  {form.choices.map((choice, index) => (
                    <li key={choice.key} className="flex items-center gap-2">
                      <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                        <input
                          type="radio"
                          name="correctKey"
                          disabled={!canEdit}
                          checked={form.correctKey === choice.key}
                          onChange={() => patch("correctKey", choice.key)}
                        />
                        {choice.key}
                      </label>
                      <TextInput
                        aria-label={`متن گزینه ${choice.key}`}
                        value={choice.text}
                        disabled={!canEdit}
                        onChange={(e) => updateChoice(index, e.target.value)}
                        className="flex-1"
                      />
                    </li>
                  ))}
                </ul>
              </fieldset>
              {canEdit ? (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold"
                    onClick={addChoice}
                    disabled={form.choices.length >= 6}
                  >
                    افزودن گزینه
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف گزینه ${form.choices[form.choices.length - 1]?.key ?? ""}`}
                    className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold"
                    onClick={removeChoice}
                    disabled={form.choices.length <= 2}
                  >
                    حذف گزینه
                  </button>
                </div>
              ) : null}
            </DashboardPanel>
          ) : (
            <DashboardPanel>
              <Field label="راهنمای نمره‌دهی (اختیاری)">
                <textarea
                  className="field-control mt-1.5 min-h-24"
                  value={form.essayRubric}
                  disabled={!canEdit}
                  onChange={(e) => patch("essayRubric", e.target.value)}
                />
              </Field>
            </DashboardPanel>
          )}

          <DashboardPanel>
            <h2 className="font-extrabold">دسترسی</h2>
            <div className="mt-3 grid gap-2">
              {visibilityOptions.map((option) => (
                <label
                  key={option.id}
                  className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3 ${
                    form.visibility === option.id
                      ? "border-primary bg-soft/60"
                      : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    disabled={!canEdit}
                    checked={form.visibility === option.id}
                    onChange={() => patch("visibility", option.id)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-extrabold">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-xs leading-6 text-muted-fg">
                      {option.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </DashboardPanel>

          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <SubmitButton loading={submitting} className="w-auto px-6">
                {questionId ? "ذخیره تغییرات" : "ثبت سوال"}
              </SubmitButton>
              {questionId ? (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border border-danger/40 px-4 text-sm font-bold text-danger"
                  onClick={requestDelete}
                >
                  حذف
                </button>
              ) : null}
            </div>
          ) : null}
        </form>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="حذف سوال"
        description={deleteDescription}
        confirmLabel="حذف سوال"
        busy={deletingQuestion}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </DashboardPage>
  );
}
