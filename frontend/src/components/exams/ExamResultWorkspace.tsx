"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CircleCheck,
  CircleX,
  CircleDot,
  MinusCircle,
} from "lucide-react";
import { getExamAttemptResult } from "@/lib/api/exams";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
  ScoreRing,
  StatCard,
} from "@/components/dashboard/ui";
import { formatFaDay } from "@/lib/tasks/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  ExamError,
  TYPE_LABELS,
  type ExamResultView,
} from "@/lib/exams/types";

function dayKey(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

export function ExamResultWorkspace({ attemptId }: { attemptId: string }) {
  const [result, setResult] = useState<ExamResultView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const next = await getExamAttemptResult(attemptId);
        if (!cancelled) setResult(next);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری نتیجه ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId, reloadKey]);

  const weakTopics = result
    ? result.topicBreakdown
        .filter((topic) => topic.percent < 60)
        .slice(0, 3)
    : [];

  return (
    <DashboardPage>
      <PageHero
        kicker="نتیجه آزمون"
        title={result?.examTitle ?? "آزمون"}
        description={
          result?.submittedAt
            ? `ارسال شده در ${formatFaDay(dayKey(result.submittedAt))}`
            : undefined
        }
        action={
          <Link
            href="/exams"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border px-4 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            بازگشت
          </Link>
        }
      />

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}

      {loading ? (
        <DashboardPanel className="mt-4">
          <p className="text-sm text-muted-fg">در حال بارگذاری نتیجه…</p>
        </DashboardPanel>
      ) : result ? (
        <div className="mt-4 grid gap-3">
          <DashboardPanel padding="p-5">
            <div className="flex flex-wrap items-center gap-5">
              <ScoreRing value={result.percent} label="درصد" size={104} />
              <div className="min-w-0 flex-1">
                <p className="font-sans text-2xl font-extrabold tabular-nums">
                  {toFaDigits(String(result.score))} از{" "}
                  {toFaDigits(String(result.maxScore))}
                </p>
                <p className="mt-1 text-sm text-muted-fg">
                  {result.status === "graded" ? "تصحیح شده" : "خودکار تصحیح شد"}
                  {result.essayPending
                    ? " · سوالات تشریحی در انتظار تصحیح"
                    : ""}
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <StatCard
                label="درست"
                value={result.correctCount}
                icon={CircleCheck}
                tone="primary"
              />
              <StatCard
                label="نادرست"
                value={result.wrongCount}
                icon={CircleX}
                tone="accent"
              />
              <StatCard
                label="بدون پاسخ"
                value={result.blankCount}
                icon={CircleDot}
                tone="muted"
              />
            </div>
          </DashboardPanel>

          {result.topicBreakdown.length > 0 ? (
            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">عملکرد بر اساس مبحث</h2>
              <div className="mt-3 space-y-2">
                {result.topicBreakdown.map((topic) => (
                  <div key={topic.topic}>
                    <div className="flex justify-between text-xs font-semibold text-muted-fg">
                      <span>{topic.topic}</span>
                      <span>{toFaDigits(String(topic.percent))}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-soft">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, topic.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {weakTopics.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {weakTopics.map((topic) => (
                    <Link
                      key={topic.topic}
                      href={`/chat?subject=math&prompt=${encodeURIComponent(
                        `تمرینی درباره ${topic.topic} به من بده.`,
                      )}`}
                      className="btn-secondary inline-flex min-h-11 items-center px-3 text-xs font-bold"
                    >
                      تمرین با معلم: {topic.topic}
                    </Link>
                  ))}
                </div>
              ) : null}
            </DashboardPanel>
          ) : null}

          <div className="space-y-3">
            <h2 className="text-sm font-extrabold">مرور سوالات</h2>
            {result.questions.map((question, index) => (
              <DashboardPanel key={question.examQuestionId} padding="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-muted-fg">
                    سوال {toFaDigits(String(index + 1))} ·{" "}
                    {TYPE_LABELS[question.type]} · {toFaDigits(question.points)} نمره
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      question.isCorrect === true
                        ? "text-success"
                        : question.isCorrect === false
                          ? "text-danger"
                          : "text-warning"
                    }`}
                  >
                    {question.isCorrect === true ? (
                      <CircleCheck className="h-4 w-4" aria-hidden />
                    ) : question.isCorrect === false ? (
                      <CircleX className="h-4 w-4" aria-hidden />
                    ) : (
                      <MinusCircle className="h-4 w-4" aria-hidden />
                    )}
                    {question.isCorrect === true
                      ? "درست"
                      : question.isCorrect === false
                        ? "نادرست"
                        : "در انتظار تصحیح"}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-7">{question.stem}</p>
                {question.type === "essay" ? (
                  <div className="mt-2 space-y-1 text-sm">
                    <p className="text-muted-fg">پاسخ شما: {question.essayText || "—"}</p>
                    <p className="text-xs text-warning">
                      نمره تشریحی توسط معلم تعیین می‌شود.
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {(question.correctKey ? [question.correctKey] : []).map(
                      (key) => (
                        <p
                          key={key}
                          className="inline-flex items-center gap-1 text-success"
                        >
                          <CircleCheck className="h-4 w-4" aria-hidden />
                          گزینه درست: {key}
                        </p>
                      ),
                    )}
                    <p
                      className={`inline-flex items-center gap-1 ${
                        question.selectedKey ? "text-foreground" : "text-muted-fg"
                      }`}
                    >
                      <CircleDot className="h-4 w-4" aria-hidden />
                      گزینه شما: {question.selectedKey ?? "بدون پاسخ"}
                    </p>
                  </div>
                )}
                {question.explanation ? (
                  <p className="mt-2 text-xs leading-6 text-muted-fg">
                    {question.explanation}
                  </p>
                ) : null}
              </DashboardPanel>
            ))}
          </div>
        </div>
      ) : null}
    </DashboardPage>
  );
}
