"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  deleteExam,
  getExamQuota,
  getStudentExamAnalytics,
  listAvailableExams,
  listExams,
} from "@/lib/api/exams";
import { getSubjectLabel } from "@/lib/curriculum";
import type { User } from "@/lib/auth/types";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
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
  canManageQuestionBank,
  type Exam,
  type ExamQuota,
  type StudentExamAnalytics,
  type TakerExam,
} from "@/lib/exams/types";
import { ExamTabs, type ExamTab } from "./ExamTabs";

export function ExamsWorkspace() {
  const { user } = useAuth();
  const [tab, setTab] = useState<ExamTab>("mine");
  const [children, setChildren] = useState<User[]>([]);
  const [childrenReady, setChildrenReady] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [items, setItems] = useState<Exam[]>([]);
  const [available, setAvailable] = useState<TakerExam[]>([]);
  const [analytics, setAnalytics] = useState<StudentExamAnalytics | null>(null);
  const [quota, setQuota] = useState<ExamQuota | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteExam, setPendingDeleteExam] = useState<Exam | null>(null);
  const [deletingExam, setDeletingExam] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const isParent = user?.role === "parent";
  const isStaff = canManageQuestionBank(user?.role);

  useEffect(() => {
    if (!user) return;
    if (user.role !== "parent") return;
    let cancelled = false;
    void fetchMyChildren()
      .then((next) => {
        if (cancelled) return;
        setChildren(next);
        setStudentId((current) =>
          current && next.some((child) => child.id === current)
            ? current
            : (next[0]?.id ?? ""),
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setChildrenReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  useEffect(() => {
    if (!user) return;
    if (isParent && !studentId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [examItems, examQuota, availableItems] = await Promise.all([
          listExams(isParent ? { studentId } : {}),
          getExamQuota(),
          user.role === "student" ? listAvailableExams() : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setItems(examItems);
        setQuota(examQuota);
        setAvailable(availableItems);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری آزمون‌ها ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isParent, studentId, reloadKey]);

  useEffect(() => {
    if (!user || tab !== "analytics" || isStaff) return;
    let cancelled = false;
    void getStudentExamAnalytics(isParent && studentId ? { studentId } : {})
      .then((next) => {
        if (!cancelled) setAnalytics(next);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری تحلیل ناموفق بود. دوباره تلاش کنید.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user, tab, isParent, studentId, isStaff]);

  function requestDelete(exam: Exam) {
    setPendingDeleteExam(exam);
  }

  async function confirmDelete() {
    if (!pendingDeleteExam || deletingExam) return;
    const exam = pendingDeleteExam;
    setDeletingExam(true);
    try {
      await deleteExam(exam.id);
      setItems((prev) => prev.filter((item) => item.id !== exam.id));
      const nextQuota = await getExamQuota();
      setQuota(nextQuota);
      setPendingDeleteExam(null);
    } catch (err) {
      setError(err instanceof ExamError ? err.message : "حذف آزمون ناموفق بود. دوباره تلاش کنید.");
      setPendingDeleteExam(null);
    } finally {
      setDeletingExam(false);
    }
  }

  const quotaLabel = quota?.unlimited ? (
    "بدون سقف"
  ) : quota ? (
    <>
      {toFaDigits(quota.used)} از {quota.limit != null ? toFaDigits(quota.limit) : "نامحدود"} در ماه{" "}
      <span dir="ltr">{quota.month}</span>
    </>
  ) : (
    "—"
  );
  const showLoading = isParent && !childrenReady ? true : loading;

  if (isParent && childrenReady && children.length === 0) {
    return (
      <DashboardPage>
        <DashboardPanel padding="p-8" className="mx-auto max-w-lg text-center">
          <p className="font-bold">هنوز فرزندی به حساب شما متصل نیست.</p>
          <p className="mt-2 text-sm leading-7 text-muted-fg">
            کد دعوت دانش\u200cآموز را در پروفایل وارد کنید تا بتوانید آزمون بسازید.
          </p>
          <Link href="/profile" className="btn-primary mt-5 inline-flex">
            پروفایل و کد دعوت
          </Link>
        </DashboardPanel>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="آزمون\u200cساز هوشمند"
        title="آرشیو آزمون‌ها"
        description="آزمون بسازید، در آزمون\u200cها شرکت کنید و عملکرد خود را تحلیل کنید."
        action={
          <div className="flex flex-wrap gap-2">
            {isStaff ? (
              <Link
                href="/question-bank"
                className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold"
              >
                بانک سوال
              </Link>
            ) : null}
            <Link
              href="/exams/new"
              className="btn-primary inline-flex min-h-11 items-center gap-2 px-4"
            >
              <Plus className="h-4 w-4" aria-hidden />
              ساخت آزمون
            </Link>
          </div>
        }
        meta={
          <span className="rounded-xl border border-border bg-soft/50 px-3 py-2 text-xs font-bold text-muted-fg">
            سهمیه: {quotaLabel}
          </span>
        }
      />

      <ExamTabs active={tab} onChange={setTab} />

      {isParent ? (
        <DashboardPanel className="mt-4" padding="p-3">
          <label className="block text-sm font-semibold">
            فرزند
            <select
              className="field-control mt-1.5"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              {children.length === 0 ? (
                <option value="">فرزندی متصل نیست</option>
              ) : (
                children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.profile.fullName || child.email}
                  </option>
                ))
              )}
            </select>
          </label>
        </DashboardPanel>
      ) : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}

      {tab === "mine" ? (
        <div className="mt-4 grid gap-3">
          {showLoading ? (
            <DashboardPanel>
              <p className="text-sm text-muted-fg">در حال بارگذاری…</p>
            </DashboardPanel>
          ) : items.length === 0 ? (
            <DashboardPanel>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft text-primary-deep">
                  <ClipboardList className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="font-extrabold">هنوز آزمونی ندارید</h2>
                  <p className="mt-1 text-sm leading-7 text-muted-fg">
                    با انتخاب از بانک سوال یا تولید خودکار، اولین آزمون را بسازید.
                  </p>
                </div>
              </div>
            </DashboardPanel>
          ) : (
            items.map((exam) => {
              const canTake =
                !isStaff &&
                exam.status === "ready" &&
                (exam.access !== "owner" ||
                  exam.ownerStudentId === user?.id);
              return (
                <DashboardPanel key={exam.id} padding="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/exams/${exam.id}`}
                        className="text-base font-extrabold text-foreground hover:text-primary-deep"
                      >
                        {exam.title}
                      </Link>
                      <p className="mt-1 text-sm text-muted-fg">
                        پایه {toFaDigits(exam.grade)} · {getSubjectLabel(exam.subject as never)}
                        {exam.topic ? ` · ${exam.topic}` : ""}
                        {exam.difficulty
                          ? ` · ${DIFFICULTY_LABELS[exam.difficulty]}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-muted-fg">
                        {toFaDigits(exam.questionCount)} سوال · {STATUS_LABELS[exam.status]} ·{" "}
                        {ACCESS_LABELS[exam.access]}
                        {exam.durationMinutes
                          ? ` · ${toFaDigits(exam.durationMinutes)} دقیقه`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canTake ? (
                        <Link
                          href={`/exams/${exam.id}/take`}
                          className="btn-primary inline-flex min-h-10 items-center px-3 text-sm font-bold"
                        >
                          شروع آزمون
                        </Link>
                      ) : null}
                      <Link
                        href={`/exams/${exam.id}`}
                        className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm font-bold"
                      >
                        جزئیات
                      </Link>
                      <button
                        type="button"
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-border text-muted-fg hover:text-danger"
                        aria-label="حذف آزمون"
                        onClick={() => requestDelete(exam)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </DashboardPanel>
              );
            })
          )}
        </div>
      ) : null}

      {tab === "take" ? (
        <div className="mt-4 grid gap-3">
          {showLoading ? (
            <DashboardPanel>
              <p className="text-sm text-muted-fg">در حال بارگذاری…</p>
            </DashboardPanel>
          ) : available.length === 0 ? (
            <DashboardPanel>
              <p className="font-bold">آزمون آماده\u200cای برای شرکت وجود ندارد.</p>
              <p className="mt-1 text-sm text-muted-fg">
                به محض انتشار آزمون همگانی یا همپایه، اینجا نمایان می\u200cشود.
              </p>
            </DashboardPanel>
          ) : (
            available.map((exam) => (
              <DashboardPanel key={exam.id} padding="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold">{exam.title}</h2>
                    <p className="mt-1 text-sm text-muted-fg">
                      {getSubjectLabel(exam.subject as never)} · {exam.grade} ·{" "}
                      {toFaDigits(exam.questionCount)} سوال
                      {exam.durationMinutes
                        ? ` · ${toFaDigits(exam.durationMinutes)} دقیقه`
                        : ""}
                    </p>
                  </div>
                  <Link
                    href={`/exams/${exam.id}/take`}
                    className="btn-primary inline-flex min-h-10 items-center px-4 text-sm font-bold"
                  >
                    شروع آزمون
                  </Link>
                </div>
              </DashboardPanel>
            ))
          )}
        </div>
      ) : null}

      {tab === "analytics" ? (
        <div className="mt-4 grid gap-3">
          <DashboardPanel padding="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">تحلیل عملکرد</h2>
                <p className="mt-1 text-sm text-muted-fg">
                  روند نمرات، میانگین دروس و دقت مباحث را ببینید.
                </p>
              </div>
              <Link
                href="/exams/analysis"
                className="btn-secondary inline-flex min-h-10 items-center px-4 text-sm font-bold"
              >
                باز کردن تحلیل
              </Link>
            </div>
          </DashboardPanel>
          {isStaff ? null : analytics ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <DashboardPanel>
                <p className="text-xs font-bold text-muted-fg">آزمون\u200cهای تکمیل\u200cشده</p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {analytics.completedCount}
                </p>
              </DashboardPanel>
              <DashboardPanel>
                <p className="text-xs font-bold text-muted-fg">میانگین درصد</p>
                <p className="mt-1 font-display text-2xl font-bold">
                  {analytics.averagePercent}%
                </p>
              </DashboardPanel>
            </div>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingDeleteExam !== null}
        title="حذف آزمون"
        description={
          pendingDeleteExam
            ? `آزمون «${pendingDeleteExam.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف آزمون"
        busy={deletingExam}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteExam(null)}
      />
    </DashboardPage>
  );
}
