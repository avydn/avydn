"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Play } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { downloadExamPdf, getExam } from "@/lib/api/exams";
import { toFaDigits } from "@/lib/calendar/jalali";
import { getSubjectLabel } from "@/lib/curriculum";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import {
  ACCESS_LABELS,
  DIFFICULTY_LABELS,
  ExamError,
  STATUS_LABELS,
  TYPE_LABELS,
  canManageQuestionBank,
  type Exam,
} from "@/lib/exams/types";

export function ExamDetailWorkspace({ examId }: { examId: string }) {
  const { user } = useAuth();
  const [exam, setExam] = useState<Exam | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const isStaff = canManageQuestionBank(user?.role);
  const canTake =
    !isStaff &&
    user?.role === "student" &&
    exam != null &&
    exam.status === "ready" &&
    (exam.access !== "owner" || exam.ownerStudentId === user.id);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const next = await getExam(examId);
        if (!cancelled) setExam(next);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری آزمون ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId, reloadKey]);

  async function handleDownload() {
    setDownloading(true);
    setError(null);
    try {
      const blob = await downloadExamPdf(examId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `novis-exam-${examId}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ExamError ? err.message : "دانلود PDF ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="جزئیات آزمون"
        title={exam?.title ?? "آزمون"}
        description={
          exam
            ? `پایه ${toFaDigits(exam.grade)} · ${getSubjectLabel(exam.subject as never)}${
                exam.topic ? ` · ${exam.topic}` : ""
              }`
            : undefined
        }
        action={
          <div className="flex flex-wrap gap-2">
            {canTake ? (
              <Link
                href={`/exams/${examId}/take`}
                className="btn-primary inline-flex min-h-11 items-center gap-2 px-4"
              >
                <Play className="h-4 w-4" aria-hidden />
                شروع آزمون
              </Link>
            ) : null}
            <Link
              href="/exams"
              className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold"
            >
              بازگشت
            </Link>
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={!exam || downloading}
              className="btn-primary inline-flex min-h-11 items-center gap-2 px-4 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden />
              {downloading ? "در حال آماده‌سازی…" : "دانلود PDF"}
            </button>
          </div>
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
          <p className="text-sm text-muted-fg">در حال بارگذاری…</p>
        </DashboardPanel>
      ) : exam ? (
        <div className="mt-4 grid gap-3">
          <DashboardPanel>
            <p className="text-sm text-muted-fg">
              {toFaDigits(exam.questionCount)} سوال · {STATUS_LABELS[exam.status]} ·{" "}
              {ACCESS_LABELS[exam.access]}
              {exam.durationMinutes ? ` · ${toFaDigits(exam.durationMinutes)} دقیقه` : ""}
              {exam.difficulty
                ? ` · ${DIFFICULTY_LABELS[exam.difficulty]}`
                : ""}
            </p>
          </DashboardPanel>
          {(exam.questions ?? []).map((link) => (
            <DashboardPanel key={link.id}>
              <p className="text-xs font-bold text-muted-fg">
                سوال {toFaDigits(link.sortOrder)} · {TYPE_LABELS[link.question.type]} ·{" "}
                {DIFFICULTY_LABELS[link.question.difficulty]} ·{" "}
                {toFaDigits(link.points)} نمره
              </p>
              <p className="mt-2 text-sm leading-7">{link.question.stem}</p>
              {link.question.choices ? (
                <ul className="mt-2 space-y-1 text-sm text-muted-fg">
                  {link.question.choices.map((choice) => (
                    <li key={choice.key}>
                      {choice.key}) {choice.text}
                      {isStaff && link.question.correctKey === choice.key
                        ? " ✓"
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              {isStaff && link.question.essayRubric ? (
                <p className="mt-2 text-xs leading-6 text-muted-fg">
                  راهنمای نمره: {link.question.essayRubric}
                </p>
              ) : null}
            </DashboardPanel>
          ))}
        </div>
      ) : null}
    </DashboardPage>
  );
}
