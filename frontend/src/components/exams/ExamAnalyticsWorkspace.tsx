"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import {
  getExamAnalysis,
  getStudentExamAnalytics,
  listExamAttempts,
  listExams,
} from "@/lib/api/exams";
import { getSubjectLabel } from "@/lib/curriculum";
import type { User } from "@/lib/auth/types";
import { childPickerModel } from "@/lib/exams/child-picker";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
  StatCard,
} from "@/components/dashboard/ui";
import { formatFaShortDay } from "@/lib/tasks/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  ChartNoAxesCombined,
  CircleCheck,
  Users,
} from "lucide-react";
import {
  ExamError,
  canManageQuestionBank,
  type Exam,
  type ExamAnalysisView,
  type ExamAttemptList,
  type StudentExamAnalytics,
} from "@/lib/exams/types";

export function ExamAnalyticsWorkspace() {
  const { user } = useAuth();
  const isStaff = canManageQuestionBank(user?.role);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState("");
  const [analysis, setAnalysis] = useState<ExamAnalysisView | null>(null);
  const [participants, setParticipants] = useState<ExamAttemptList | null>(null);
  const [student, setStudent] = useState<StudentExamAnalytics | null>(null);
  const [children, setChildren] = useState<User[]>([]);
  const [childId, setChildId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        if (isStaff) {
          const list = await listExams();
          if (cancelled) return;
          setExams(list);
          setExamId((current) =>
            current && list.some((exam) => exam.id === current)
              ? current
              : (list[0]?.id ?? ""),
          );
        } else if (user.role === "parent") {
          const list = await fetchMyChildren();
          if (cancelled) return;
          setChildren(list);
          setChildId(list[0]?.id ?? "");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری فهرست ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isStaff, reloadKey]);

  useEffect(() => {
    if (!user || loading) return;
    // A parent without a linked child has nothing to analyze: the empty state
    // is shown instead and no student id (or the parent's own id) is sent.
    if (user.role === "parent" && !childId) return;
    let cancelled = false;
    (async () => {
      setError(null);
      try {
        if (isStaff) {
          if (!examId) {
            setAnalysis(null);
            setParticipants(null);
            return;
          }
          const [next, list] = await Promise.all([
            getExamAnalysis(examId),
            listExamAttempts(examId, 1, 50),
          ]);
          if (!cancelled) {
            setAnalysis(next);
            setParticipants(list);
            setStudent(null);
          }
        } else {
          const next = await getStudentExamAnalytics(
            user.role === "parent" && childId ? { studentId: childId } : {},
          );
          if (!cancelled) {
            setStudent(next);
            setAnalysis(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError ? err.message : "بارگذاری تحلیل ناموفق بود. دوباره تلاش کنید.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, loading, isStaff, examId, childId]);

  const childPicker = childPickerModel(children);

  return (
    <DashboardPage>
      <PageHero
        kicker="تحلیل آزمون"
        title={isStaff ? "تحلیل آزمون‌ها" : "عملکرد آزمونی من"}
        description={
          isStaff
            ? "توزیع نمرات، دقت سوالات و شرکت‌کنندگان را بررسی کنید."
            : "روند نمرات، میانگین دروس و دقت مباحث خود را ببینید."
        }
        action={
          <Link
            href="/exams"
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold"
          >
            بازگشت به آزمون‌ها
          </Link>
        }
      />

      {isStaff ? (
        <DashboardPanel className="mt-4" padding="p-3">
          <label className="block text-sm font-semibold">
            آزمون
            <select
              className="field-control mt-1.5"
              value={examId}
              onChange={(event) => setExamId(event.target.value)}
            >
              {exams.length === 0 ? (
                <option value="">آزمونی وجود ندارد</option>
              ) : (
                exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.title}
                  </option>
                ))
              )}
            </select>
          </label>
        </DashboardPanel>
      ) : user?.role === "parent" ? (
        loading ? null : childPicker.isEmpty ? (
          error ? null : (
            <DashboardPanel className="mt-4" padding="p-8">
              <div className="mx-auto max-w-lg text-center">
                <p className="font-bold">هنوز فرزندی به حساب شما متصل نیست.</p>
                <p className="mt-2 text-sm leading-7 text-muted-fg">
                  کد دعوت دانش‌آموز را در پروفایل وارد کنید؛ پس از تأیید او، تحلیل
                  آزمون‌هایش اینجا نمایش داده می‌شود.
                </p>
                <Link href="/profile" className="btn-primary mt-5 inline-flex">
                  پروفایل و کد دعوت
                </Link>
              </div>
            </DashboardPanel>
          )
        ) : (
          <DashboardPanel className="mt-4" padding="p-3">
            <label className="block text-sm font-semibold">
              فرزند
              <select
                className="field-control mt-1.5"
                value={childId}
                onChange={(event) => setChildId(event.target.value)}
              >
                {childPicker.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </DashboardPanel>
        )
      ) : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError(null);
            setLoading(true);
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}

      {loading ? (
        <DashboardPanel className="mt-4">
          <p className="text-sm text-muted-fg">در حال بارگذاری تحلیل…</p>
        </DashboardPanel>
      ) : isStaff ? (
        analysis ? (
          <div className="mt-4 grid gap-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <StatCard
                label="شرکت‌کنندگان"
                value={analysis.exam.attemptCount}
                icon={Users}
              />
              <StatCard
                label="تعداد سوال"
                value={analysis.exam.questionCount}
                icon={ChartNoAxesCombined}
                tone="accent"
              />
              <StatCard
                label="میانگین درصد"
                value={analysis.exam.averagePercent}
                icon={CircleCheck}
                tone="muted"
              />
            </div>

            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">توزیع نمرات</h2>
              <div className="mt-3 space-y-2">
                {analysis.scoreDistribution.map((bucket) => (
                  <div key={bucket.bucket}>
                    <div className="flex justify-between text-xs font-semibold text-muted-fg">
                      <span>{toFaDigits(bucket.bucket)}%</span>
                      <span>{toFaDigits(String(bucket.count))}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-soft">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.min(
                            100,
                            (bucket.count /
                              Math.max(1, analysis.exam.attemptCount)) *
                              100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </DashboardPanel>

            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">تحلیل سوالات</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-right text-sm">
                  <thead className="text-xs text-muted-fg">
                    <tr>
                      <th className="py-2">سوال</th>
                      <th>پاسخ‌داده</th>
                      <th>درست</th>
                      <th>درصد درستی</th>
                      <th>رایج‌ترین خطا</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.questions.map((question) => (
                      <tr key={question.examQuestionId} className="border-t border-border/60">
                        <td className="py-2">
                          <span className="line-clamp-1">{question.stem}</span>
                        </td>
                        <td>{toFaDigits(String(question.answered))}</td>
                        <td>{toFaDigits(String(question.correct))}</td>
                        <td>{toFaDigits(String(question.correctRate))}%</td>
                        <td>{question.misconception ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DashboardPanel>

            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">مباحث</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {analysis.topics.length === 0 ? (
                  <p className="text-sm text-muted-fg">داده‌ای وجود ندارد.</p>
                ) : (
                  analysis.topics.map((topic) => (
                    <span
                      key={topic.topic}
                      className="rounded-xl border border-border px-3 py-2 text-xs font-bold"
                    >
                      {topic.topic} · {toFaDigits(String(topic.correctRate))}%
                    </span>
                  ))
                )}
              </div>
            </DashboardPanel>

            {analysis.timeline.length > 0 ? (
              <DashboardPanel padding="p-4">
                <h2 className="text-sm font-extrabold">زمان‌بندی تلاش‌ها</h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {analysis.timeline.map((point) => (
                    <span
                      key={point.date}
                      className="rounded-xl bg-soft px-3 py-2 text-xs font-bold"
                    >
                      {formatFaShortDay(point.date)} ·{" "}
                      {toFaDigits(String(point.attempts))} تلاش ·{" "}
                      {toFaDigits(String(point.averagePercent))}%
                    </span>
                  ))}
                </div>
              </DashboardPanel>
            ) : null}

            {participants && participants.items.length > 0 ? (
              <DashboardPanel padding="p-4">
                <h2 className="text-sm font-extrabold">شرکت‌کنندگان</h2>
                <ul className="mt-2 divide-y divide-border/60 text-sm">
                  {participants.items.map((item) => (
                    <li key={item.attemptId} className="flex justify-between gap-2 py-2">
                      <span>{item.studentName}</span>
                      <span className="text-muted-fg">
                        {item.score == null
                          ? "در حال انجام"
                          : `${toFaDigits(String(item.percent))}%`}
                      </span>
                    </li>
                  ))}
                </ul>
              </DashboardPanel>
            ) : null}
          </div>
        ) : (
          <DashboardPanel className="mt-4">
            <p className="text-sm text-muted-fg">
              آزمونی برای تحلیل وجود ندارد. ابتدا یک آزمون بسازید.
            </p>
          </DashboardPanel>
        )
      ) : student ? (
        <div className="mt-4 grid gap-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <StatCard
              label="آزمون‌های تکمیل‌شده"
              value={student.completedCount}
              icon={CircleCheck}
            />
            <StatCard
              label="میانگین درصد"
              value={student.averagePercent}
              icon={ChartNoAxesCombined}
              tone="accent"
            />
            <StatCard
              label="ثانیه به ازای سوال"
              value={student.timePerQuestionSeconds}
              icon={Users}
              tone="muted"
            />
          </div>

          <DashboardPanel padding="p-4">
            <h2 className="text-sm font-extrabold">روند نمرات</h2>
            {student.trend.length === 0 ? (
              <p className="mt-2 text-sm text-muted-fg">
                هنوز آزمون تکمیل‌شده‌ای ثبت نشده است.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {student.trend.map((point) => (
                  <li
                    key={point.attemptId}
                    className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 text-sm last:border-0"
                  >
                    <span>{point.examTitle}</span>
                    <span className="font-bold">
                      {toFaDigits(String(point.percent))}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DashboardPanel>

          <div className="grid gap-3 sm:grid-cols-2">
            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">میانگین دروس</h2>
              <div className="mt-2 space-y-2">
                {student.subjects.length === 0 ? (
                  <p className="text-sm text-muted-fg">داده‌ای وجود ندارد.</p>
                ) : (
                  student.subjects.map((subject) => (
                    <div key={subject.subject} className="flex justify-between text-sm">
                      <span>{getSubjectLabel(subject.subject as never)}</span>
                      <span>{toFaDigits(String(subject.averagePercent))}%</span>
                    </div>
                  ))
                )}
              </div>
            </DashboardPanel>
            <DashboardPanel padding="p-4">
              <h2 className="text-sm font-extrabold">دقت مباحث</h2>
              <div className="mt-2 space-y-2">
                {student.topics.length === 0 ? (
                  <p className="text-sm text-muted-fg">داده‌ای وجود ندارد.</p>
                ) : (
                  student.topics.map((topic) => (
                    <div key={topic.topic} className="flex justify-between text-sm">
                      <span>{topic.topic}</span>
                      <span>{toFaDigits(String(topic.correctRate))}%</span>
                    </div>
                  ))
                )}
              </div>
            </DashboardPanel>
          </div>
        </div>
      ) : null}
    </DashboardPage>
  );
}
