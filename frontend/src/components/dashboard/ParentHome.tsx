"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Check,
  Download,
  Flame,
  Info,
  MessageCircleQuestion,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { GRADES } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { fetchMyChildren } from "@/lib/api/profile";
import { downloadWeeklyReportPdf, getParentDashboard } from "@/lib/api/dashboard";
import { getSubjectLabel } from "@/lib/curriculum";
import {
  DashboardError,
  type ParentAlert,
  type ParentDashboardData,
} from "@/lib/dashboard/types";
import { LineChart, RadarChart } from "./charts";
import { SubjectComparison } from "./SubjectComparison";
import { TodayTasksCard } from "@/components/tasks/TodayTasksCard";
import {
  DashboardMessage,
  DashboardPage,
  DashboardPanel,
  DashboardSkeleton,
  PanelHeader,
  ScoreRing,
  StatCard,
  easeOut,
  timeGreeting,
} from "./ui";

function AlertIcon({ severity }: { severity: ParentAlert["severity"] }) {
  if (severity === "urgent") {
    return <AlertTriangle className="h-4 w-4 text-danger" aria-hidden />;
  }
  if (severity === "attention") {
    return <Bell className="h-4 w-4 text-primary-deep" aria-hidden />;
  }
  return <Info className="h-4 w-4 text-muted-fg" aria-hidden />;
}

function severityStyles(severity: ParentAlert["severity"]) {
  if (severity === "urgent") return "border-accent/40 bg-accent/8";
  if (severity === "attention") return "border-primary/35 bg-soft/50";
  return "border-border bg-soft/25";
}

export function ParentHome() {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [data, setData] = useState<ParentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missingChild, setMissingChild] = useState(false);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [loading, setLoading] = useState(true);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        setMissingChild(false);
        setPendingApproval(false);
        const children = await fetchMyChildren();
        // #23: a pending link grants no dashboard access until approved.
        const child = children.find((c) => c.profile.linkVerified) ?? null;
        if (!child) {
          if (!cancelled) {
            setData(null);
            if (children.length > 0) {
              setPendingApproval(true);
            } else {
              setMissingChild(true);
            }
          }
          return;
        }
        const next = await getParentDashboard(child.id);
        if (!cancelled) setData(next);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof DashboardError ? err.message : "بارگذاری داشبورد اولیاء ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (!user) return null;

  const firstName = user.profile.fullName.split(" ")[0] ?? user.profile.fullName;

  if (loading) {
    return <DashboardSkeleton label="در حال آماده‌سازی پیشرفت فرزند…" />;
  }

  if (missingChild) {
    return (
      <DashboardMessage
        title="هنوز فرزندی به حساب شما متصل نیست."
        body="کد دعوت دانش‌آموز را در پروفایل وارد کنید تا پیشرفت او اینجا دیده شود."
        action={
          <Link href="/profile" className="btn-primary">
            پروفایل و کد دعوت
          </Link>
        }
      />
    );
  }

  if (pendingApproval) {
    return (
      <DashboardMessage
        title="در انتظار تأیید فرزند"
        body="کد دعوت ارسال شده است؛ پس از تأیید دانش‌آموز در پروفایل او، پیشرفت فرزند اینجا دیده می‌شود."
        action={
          <Link href="/profile" className="btn-primary">
            پروفایل
          </Link>
        }
      />
    );
  }

  if (error || !data) {
    return (
      <DashboardMessage
        title={error ?? "داده‌ای یافت نشد."}
        action={
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            تلاش دوباره
          </button>
        }
      />
    );
  }

  const childFirst = data.child.fullName.split(" ")[0] ?? data.child.fullName;
  const gradeLabel = GRADES.find((g) => g.value === data.child.grade)?.label;
  const deltaPositive = data.weeklyDelta >= 0;
  const peerDelta = data.overallScore - data.peerOverallAverage;

  return (
    <DashboardPage>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-12 xl:items-stretch">
        <DashboardPanel className="sm:col-span-2 lg:col-span-4 xl:col-span-4" padding="p-4">
          <div className="flex h-full flex-col justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-primary-deep">{timeGreeting()}</p>
              <h1 className="mt-0.5 text-xl font-extrabold tracking-tight">سلام {firstName}</h1>
              <p className="mt-1 text-xs leading-5 text-muted-fg">
                وضعیت {childFirst}
                {gradeLabel ? ` · ${gradeLabel}` : ""} — پیشرفت و گزارش هفتگی
              </p>
            </div>
            <span className="inline-flex min-h-10 w-fit items-center gap-2 rounded-xl border border-border bg-surface/80 px-3 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary-deep" aria-hidden />
              <span className="font-mono tracking-wider" dir="ltr">
                {data.child.inviteCode}
              </span>
            </span>
          </div>
        </DashboardPanel>

        <DashboardPanel
          className="flex items-center justify-center xl:col-span-2"
          padding="px-3 py-3"
        >
          <ScoreRing value={data.overallScore} label="نمره کلی" />
        </DashboardPanel>

        <StatCard
          className="xl:col-span-2"
          delay={0.04}
          icon={TrendingUp}
          label="نسبت به هم‌پایه"
          value={Math.abs(peerDelta)}
          hint={
            <span className={peerDelta >= 0 ? "text-primary-deep" : "text-accent-ink"}>
              {peerDelta >= 0 ? "بالاتر از میانگین" : "پایین‌تر از میانگین"}
            </span>
          }
          suffix={<span className="text-[11px] font-bold text-muted-fg">امتیاز</span>}
        />
        <StatCard
          className="xl:col-span-2"
          delay={0.08}
          icon={Flame}
          tone="accent"
          label="روز‌های پیاپی"
          value={data.streakDays}
          hint="پیوستگی مطالعه فرزند"
        />
        <StatCard
          className="xl:col-span-2"
          delay={0.12}
          icon={Sparkles}
          label="سوال این هفته"
          value={data.questionsThisWeek}
          hint={
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                deltaPositive ? "text-primary-deep" : "text-accent-ink"
              }`}
            >
              {deltaPositive ? (
                <TrendingUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" aria-hidden />
              )}
              {deltaPositive ? "+" : ""}
              {toFaDigits(data.weeklyDelta)} در ۶ هفته
            </span>
          }
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-12 lg:items-stretch">
        <DashboardPanel delay={0.1} className="flex h-full flex-col lg:col-span-5">
          <PanelHeader
            icon={Bell}
            title="اعلان‌های توجه"
            description="وقتی پیشرفت نیاز به پیگیری دارد"
          />
          <ul className="min-h-0 flex-1 space-y-2">
            {data.alerts.map((alert, index) => (
              <motion.li
                key={alert.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.12 + index * 0.05, ease: easeOut }}
                className={`rounded-xl border px-3 py-2.5 ${severityStyles(alert.severity)}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex min-w-0 items-center gap-2 text-sm font-bold">
                    <AlertIcon severity={alert.severity} />
                    <span className="truncate">{alert.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-muted-fg">{alert.at}</span>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-fg">{alert.body}</p>
                {alert.subject ? (
                  <p className="mt-1 text-[11px] font-bold text-primary-deep">
                    {getSubjectLabel(alert.subject)}
                  </p>
                ) : null}
              </motion.li>
            ))}
          </ul>
        </DashboardPanel>

        <div className="h-full min-h-0 lg:col-span-7">
          <TodayTasksCard studentId={data.child.id} delay={0.12} />
        </div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-12 lg:items-stretch">
        <DashboardPanel delay={0.16} className="flex h-full flex-col lg:col-span-4">
          <PanelHeader
            kicker="عملکرد"
            title="نقشه دروس"
            description="رادار نسبت به میانگین هم‌پایه"
          />
          <div className="flex min-h-0 flex-1 items-center">
            <RadarChart scores={data.subjectScores} audience="parent" />
          </div>
        </DashboardPanel>

        <DashboardPanel delay={0.2} className="flex h-full flex-col lg:col-span-4">
          <PanelHeader kicker="روند" title="روند هفتگی" description="شش هفته اخیر" />
          <div className="flex min-h-0 flex-1 items-center">
            <LineChart points={data.weeklyTrend} audience="parent" />
          </div>
        </DashboardPanel>

        <DashboardPanel delay={0.24} className="flex h-full flex-col lg:col-span-4">
          <PanelHeader
            icon={MessageCircleQuestion}
            title="سوالات پایشی"
            description={`گفت‌وگوی کوتاه با ${childFirst}`}
          />
          <ul className="min-h-0 flex-1 space-y-2">
            {data.checkInQuestions.map((q, index) => {
              const done = answered[q.id];
              return (
                <li
                  key={q.id}
                  className="rounded-xl border border-border/70 bg-surface/70 px-3 py-2.5"
                >
                  <p className="text-[11px] font-bold text-muted-fg">سوال {toFaDigits(index + 1)}</p>
                  <p className="mt-0.5 text-sm font-bold leading-5">{q.question}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted-fg">{q.hint}</p>
                  <button
                    type="button"
                    className={`mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition ${
                      done
                        ? "bg-soft text-primary-strong"
                        : "border border-border bg-surface hover:border-primary/40"
                    }`}
                    onClick={() => setAnswered((prev) => ({ ...prev, [q.id]: true }))}
                    aria-pressed={done}
                  >
                    {done ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden />
                        علامت‌گذاری شد
                      </>
                    ) : (
                      "پرسیدم"
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </DashboardPanel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-12 lg:items-stretch">
        <DashboardPanel delay={0.26} className="flex h-full flex-col lg:col-span-5">
          <PanelHeader
            title={data.weeklyReport.weekLabel}
            description="خلاصه عملکرد قابل دانلود"
            action={
              <button
                type="button"
                className="btn-secondary btn-compact"
                disabled={downloading}
                onClick={() => {
                  void (async () => {
                    setDownloadError(null);
                    setDownloading(true);
                    try {
                      await downloadWeeklyReportPdf(data.child.id);
                    } catch (err) {
                      setDownloadError(
                        err instanceof DashboardError ? err.message : "دانلود گزارش ناموفق بود. دوباره تلاش کنید.",
                      );
                    } finally {
                      setDownloading(false);
                    }
                  })();
                }}
              >
                <Download className="h-4 w-4" aria-hidden />
                {downloading ? "…" : "دانلود"}
              </button>
            }
          />
          <p className="text-xs leading-6 text-muted-fg">{data.weeklyReport.summary}</p>
          <div className="mt-3 grid min-h-0 flex-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-primary/20 bg-soft/30 p-3">
              <h3 className="text-xs font-extrabold text-primary-deep">نقاط قوت</h3>
              <ul className="mt-1.5 space-y-1.5">
                {data.weeklyReport.highlights.map((item) => (
                  <li key={item} className="text-xs leading-5 text-muted-fg">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-accent/25 bg-accent/6 p-3">
              <h3 className="text-xs font-extrabold text-accent-ink">تمرکز پیشنهادی</h3>
              <ul className="mt-1.5 space-y-1.5">
                {data.weeklyReport.focusAreas.map((item) => (
                  <li key={item} className="text-xs leading-5 text-muted-fg">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {downloadError ? (
            <p className="mt-2 text-sm text-danger" role="alert">
              {downloadError}
            </p>
          ) : null}
        </DashboardPanel>

        <DashboardPanel delay={0.3} className="flex h-full flex-col lg:col-span-7">
          <div className="grid min-h-0 flex-1 gap-4 sm:grid-cols-2">
            <div>
              <PanelHeader title="ضعیف‌ترین مباحث" description="اولویت حمایت در خانه" />
              <ul className="space-y-2">
                {data.weakTopics.map((topic, index) => (
                  <li
                    key={topic.id}
                    className="rounded-xl border border-border bg-soft/25 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{topic.topic}</p>
                        <p className="text-[11px] font-medium text-primary-deep">
                          {getSubjectLabel(topic.subject)}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold">
                        {toFaDigits(topic.mastery)}٪
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-soft">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-l from-accent to-primary"
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${topic.mastery}%` }}
                        transition={{ duration: 0.6, delay: 0.32 + index * 0.05, ease: easeOut }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex min-h-0 flex-col">
              <PanelHeader title="فعالیت اخیر" description="خلاصه یادگیری فرزند" />
              <ul className="min-h-0 flex-1 divide-y divide-border/60">
                {data.recentActivity.map((item) => (
                  <li key={item.id} className="py-2">
                    <p className="truncate text-sm font-bold">{item.title}</p>
                    <p className="text-[11px] text-muted-fg">
                      {item.subject ? getSubjectLabel(item.subject) : "عمومی"} · {item.at}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-border/70 pt-3">
                <h3 className="text-xs font-extrabold">قوی‌ترین مباحث</h3>
                <ul className="mt-1.5 space-y-1.5">
                  {data.strongTopics.map((topic) => (
                    <li
                      key={topic.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="min-w-0 truncate font-medium">
                        {topic.topic}
                        <span className="ms-1 text-[11px] text-muted-fg">
                          ({getSubjectLabel(topic.subject)})
                        </span>
                      </span>
                      <span className="shrink-0 font-extrabold text-primary-deep">
                        {toFaDigits(topic.mastery)}٪
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </DashboardPanel>
      </div>

      <motion.div
        className="mt-3"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.32, ease: easeOut }}
      >
        <SubjectComparison scores={data.subjectScores} audience="parent" />
      </motion.div>
    </DashboardPage>
  );
}
