"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Send } from "lucide-react";
import {
  saveExamAnswers,
  startExamAttempt,
  submitExamAttempt,
} from "@/lib/api/exams";
import { FormError } from "@/components/auth/FormFields";
import {
  DashboardPage,
  DashboardPanel,
  PanelHeader,
} from "@/components/dashboard/ui";
import { toFaDigits } from "@/lib/calendar/jalali";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { shouldSaveDrafts } from "@/lib/exams/drafts";
import { saveIndicator } from "@/lib/exams/autosave";
import {
  DIFFICULTY_LABELS,
  ExamError,
  TYPE_LABELS,
  type ExamAttemptView,
  type TakerQuestion,
} from "@/lib/exams/types";

type AnswerMap = Record<
  string,
  { selectedKey: string | null; essayText: string | null }
>;

function countUnansweredQuestions(
  attemptView: ExamAttemptView,
  answerMap: AnswerMap,
): number {
  return attemptView.questions.filter((question) => {
    const answer = answerMap[question.id];
    return !answer?.selectedKey && !(answer?.essayText ?? "").trim();
  }).length;
}

function toDrafts(answers: AnswerMap) {
  return Object.entries(answers).map(([examQuestionId, answer]) => ({
    examQuestionId,
    selectedKey: answer.selectedKey,
    essayText: answer.essayText,
  }));
}

function clock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${toFaDigits(String(minutes).padStart(2, "0"))}:${toFaDigits(
    String(rest).padStart(2, "0"),
  )}`;
}

export function ExamTakeWorkspace({ examId }: { examId: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<ExamAttemptView | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [answersVersion, setAnswersVersion] = useState(0);
  const [savedVersion, setSavedVersion] = useState(0);
  const [active, setActive] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const autoSubmitted = useRef(false);
  // One PATCH per attempt at a time; the debounce effect reschedules after.
  const saveInFlightRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      try {
        // Backend returns the existing active attempt (200) instead of a new one.
        const started = await startExamAttempt(examId);
        if (cancelled) return;
        setAttempt(started);
        setSavedAt(started.answersSavedAt);
        const initial: AnswerMap = {};
        for (const answer of started.answers) {
          initial[answer.examQuestionId] = {
            selectedKey: answer.selectedKey,
            essayText: answer.essayText,
          };
        }
        setAnswers(initial);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "شروع آزمون ناموفق بود. دوباره تلاش کنید.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId]);

  useEffect(() => {
    if (!attempt) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [attempt]);

  useEffect(() => {
    if (!attempt || attempt.status !== "in_progress") return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [attempt]);

  const persist = useCallback(async () => {
    if (!attempt || attempt.status !== "in_progress") return;
    if (saveInFlightRef.current) return;
    const drafts = toDrafts(answers);
    if (!shouldSaveDrafts(drafts)) {
      // The answers endpoint rejects an empty array; there is nothing to
      // save yet, so stay idle instead of sending `{ answers: [] }`.
      setSavedVersion(answersVersion);
      setSaveState("idle");
      return;
    }
    saveInFlightRef.current = true;
    setSaveState("saving");
    try {
      const saved = await saveExamAnswers(attempt.id, drafts);
      // Only this snapshot reached the server: recording its version (not the
      // latest one) keeps an edit made meanwhile pending, so the effect below
      // schedules the next save and the indicator never claims it is saved.
      setSavedAt(saved.answersSavedAt);
      setSavedVersion(answersVersion);
      setSaveState("idle");
      setError(null);
    } catch (err) {
      setSaveState("error");
      setError(
        err instanceof ExamError ? err.message : "ذخیره پاسخ\u200cها ناموفق بود. دوباره تلاش کنید.",
      );
    } finally {
      saveInFlightRef.current = false;
    }
  }, [attempt, answers, answersVersion]);

  useEffect(() => {
    if (answersVersion <= savedVersion) return;
    if (!attempt || attempt.status !== "in_progress") return;
    // `savedVersion` is a dependency so a save that settled while newer
    // answers were pending schedules the next one even without a new edit.
    const timeout = setTimeout(() => void persist(), 1800);
    return () => clearTimeout(timeout);
  }, [answersVersion, savedVersion, attempt, persist]);

  function updateAnswer(
    questionId: string,
    patch: Partial<{ selectedKey: string | null; essayText: string | null }>,
  ) {
    setAnswers((current) => ({
      ...current,
      [questionId]: {
        selectedKey: current[questionId]?.selectedKey ?? null,
        essayText: current[questionId]?.essayText ?? null,
        ...patch,
      },
    }));
    setAnswersVersion((version) => version + 1);
    setSaveState("idle");
  }

  // Actual submission, without any confirmation: manual clicks go through
  // requestSubmit (dialog when answers are missing), while the timer
  // auto-submit at expiry must go straight here and never block on a dialog.
  const submitAttempt = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const drafts = toDrafts(answers);
      // Submit grades blank answers itself and is idempotent, so only save
      // when there is at least one draft (the API rejects an empty array).
      if (shouldSaveDrafts(drafts)) {
        await saveExamAnswers(attempt.id, drafts);
      }
      await submitExamAttempt(attempt.id);
      router.replace(`/exams/attempts/${attempt.id}/result`);
    } catch (err) {
      setError(
        err instanceof ExamError ? err.message : "ارسال آزمون ناموفق بود. دوباره تلاش کنید.",
      );
      setSubmitting(false);
      setConfirmSubmitOpen(false);
    }
  }, [attempt, answers, router, submitting]);

  function requestSubmit() {
    if (!attempt || submitting) return;
    if (countUnansweredQuestions(attempt, answers) > 0) {
      setConfirmSubmitOpen(true);
      return;
    }
    void submitAttempt();
  }

  const durationMinutes = attempt?.exam.durationMinutes ?? null;
  const remaining =
    durationMinutes == null || !attempt
      ? null
      : Math.max(
          0,
          durationMinutes * 60 -
            Math.floor((now - new Date(attempt.startedAt).getTime()) / 1000),
        );

  useEffect(() => {
    if (
      remaining === 0 &&
      attempt?.status === "in_progress" &&
      !submitting &&
      !autoSubmitted.current
    ) {
      autoSubmitted.current = true;
      void submitAttempt();
    }
  }, [remaining, attempt?.status, submitting, submitAttempt]);

  if (!attempt) {
    return (
      <DashboardPage>
        <DashboardPanel className="mt-4">
          {error ? (
            <>
              <FormError message={error} />
              <Link href="/exams" className="btn-secondary mt-3 inline-flex">
                بازگشت به آزمون\u200cها
              </Link>
            </>
          ) : (
            <p className="text-sm text-muted-fg">در حال آماده\u200cسازی آزمون…</p>
          )}
        </DashboardPanel>
      </DashboardPage>
    );
  }

  const questions = attempt.questions;
  const activeQuestion = questions[active] ?? questions[0];
  const unansweredCount = countUnansweredQuestions(attempt, answers);
  const indicator = saveIndicator({ saveState, answersVersion, savedVersion });

  function questionCard(question: TakerQuestion, index: number) {
    const answer = answers[question.id] ?? { selectedKey: null, essayText: null };
    return (
      <DashboardPanel key={question.id} padding="p-4">
        <p className="text-xs font-bold text-muted-fg">
          سوال {toFaDigits(String(index + 1))} · {TYPE_LABELS[question.type]} ·{" "}
          {DIFFICULTY_LABELS[question.difficulty]} · {toFaDigits(question.points)} نمره
        </p>
        <p className="mt-2 text-sm leading-7">{question.stem}</p>
        {question.type === "essay" ? (
          <div className="mt-3">
            <textarea
              className="field-control min-h-32"
              maxLength={5000}
              value={answer.essayText ?? ""}
              onChange={(event) =>
                updateAnswer(question.id, { essayText: event.target.value })
              }
              aria-label={`پاسخ تشریحی سوال ${toFaDigits(index + 1)}`}
              placeholder="پاسخ خود را بنویسید…"
            />
            <p className="mt-1 text-xs text-muted-fg">
              {toFaDigits((answer.essayText ?? "").length)} / {toFaDigits(5000)}
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {(question.choices ?? []).map((choice) => (
              <li key={choice.key}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    className="accent-[var(--color-primary)]"
                    checked={answer.selectedKey === choice.key}
                    onChange={() =>
                      updateAnswer(question.id, { selectedKey: choice.key })
                    }
                  />
                  <span className="font-bold" dir="ltr">
                    {choice.key}
                  </span>
                  <span>{choice.text}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>
    );
  }

  return (
    <DashboardPage>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-muted-fg">در حال شرکت در آزمون</p>
          <h1 className="font-display text-xl font-extrabold">{attempt.exam.title}</h1>
        </div>
        {remaining != null ? (
          <div
            role="timer"
            aria-label="زمان باقی\u200cمانده"
            className={`rounded-xl border px-4 py-2 font-display text-lg font-bold tabular-nums ${
              remaining <= 300
                ? "border-warning text-warning"
                : "border-border"
            }`}
            dir="ltr"
          >
            {clock(remaining)}
          </div>
        ) : null}
      </div>

      <FormError message={error} />

      <p className="mt-2 min-h-5 text-xs font-semibold text-muted-fg" role="status">
        {indicator === "saving"
          ? "در حال ذخیره پاسخ\u200cها…"
          : indicator === "saved"
            ? `ذخیره شد · ${savedAt ? new Date(savedAt).toLocaleTimeString("fa-IR") : ""}`
            : indicator === "error"
              ? "ذخیره ناموفق بود. دوباره تلاش کنید."
              : ""}
      </p>
      {indicator === "error" ? (
        <button
          type="button"
          onClick={() => void persist()}
          className="btn-secondary mt-1 inline-flex min-h-10 items-center px-3 text-sm font-bold"
        >
          تلاش دوباره ذخیره
        </button>
      ) : null}

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="space-y-3">
          <div className="xl:hidden">
            {activeQuestion ? questionCard(activeQuestion, active) : null}
          </div>
          <div className="hidden space-y-3 xl:block">
            {questions.map((question, index) => questionCard(question, index))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="btn-secondary inline-flex min-h-11 items-center gap-1 px-4 text-sm font-bold disabled:opacity-50"
              disabled={active === 0}
              onClick={() => setActive((value) => Math.max(0, value - 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
              قبلی
            </button>
            <button
              type="button"
              className="btn-secondary inline-flex min-h-11 items-center gap-1 px-4 text-sm font-bold disabled:opacity-50"
              disabled={active >= questions.length - 1}
              onClick={() =>
                setActive((value) => Math.min(questions.length - 1, value + 1))
              }
            >
              بعدی
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        <aside className="xl:sticky xl:top-4 xl:h-fit">
          <DashboardPanel padding="p-3">
            <PanelHeader title="راهنمای سوالات" />
            <div className="mt-2 grid grid-cols-5 gap-1.5 xl:grid-cols-4">
              {questions.map((question, index) => {
                const answer = answers[question.id];
                const answered = Boolean(
                  answer?.selectedKey || (answer?.essayText ?? "").trim(),
                );
                return (
                  <button
                    key={question.id}
                    type="button"
                    aria-label={`رفتن به سوال ${toFaDigits(index + 1)}`}
                    aria-current={active === index ? "true" : undefined}
                    onClick={() => setActive(index)}
                    className={`flex h-10 items-center justify-center rounded-lg border text-xs font-bold ${
                      active === index
                        ? "border-primary-deep bg-primary-deep text-on-primary"
                        : answered
                          ? "border-success text-success"
                          : "border-border text-muted-fg"
                    }`}
                  >
                    {answered ? (
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      toFaDigits(String(index + 1))
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={requestSubmit}
              disabled={submitting || attempt.status !== "in_progress"}
              className="btn-primary mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm font-bold disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden />
              {submitting ? "در حال ارسال…" : "ارسال آزمون"}
            </button>
            <p className="mt-2 text-center text-xs text-muted-fg">
              پاسخ\u200cها به\u200cصورت خودکار ذخیره می\u200cشوند.
            </p>
          </DashboardPanel>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="ارسال آزمون"
        description={`${toFaDigits(unansweredCount)} سوال بدون پاسخ است. با ارسال آزمون، پاسخ‌های خالی ثبت می‌شوند و امکان تغییر پاسخ‌ها وجود ندارد.`}
        confirmLabel="ارسال آزمون"
        busy={submitting}
        onConfirm={() => void submitAttempt()}
        onCancel={() => setConfirmSubmitOpen(false)}
      />
    </DashboardPage>
  );
}
