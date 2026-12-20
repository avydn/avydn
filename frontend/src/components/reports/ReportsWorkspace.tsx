"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import { getRankEstimate, getReportCard } from "@/lib/api/reports";
import type { RankEstimate, ReportCard } from "@/lib/reports/types";
import { resolveReportStudentId } from "@/lib/reports/student-selection";
import { formatFaDate } from "@/lib/calendar/jalali";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import { ErrorState } from "@/components/ui/ErrorState";
import { RankEstimateCard } from "./RankEstimateCard";
import { ReportCardTable } from "./ReportCardTable";
import { ReportPdfButton } from "./ReportPdfButton";

type Period = "term" | "30" | "90";

function rangeFor(period: Period): { from?: string; to?: string } {
  const to = new Date();
  const from = new Date(to);
  from.setDate(to.getDate() - (period === "30" ? 29 : period === "90" ? 89 : 119));
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export function ReportsWorkspace() {
  const { user } = useAuth();
  const isParent = user?.role === "parent";
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [children, setChildren] = useState<Array<{ id: string; fullName: string }>>([]);
  const [childrenReady, setChildrenReady] = useState(false);
  const [period, setPeriod] = useState<Period>("term");
  const [card, setCard] = useState<ReportCard | null>(null);
  const [estimate, setEstimate] = useState<RankEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // #117: a parent must never request with their own id. The default comes
  // from the resolved children list (first child); an explicit select choice
  // wins, and nothing is requested while children are still loading.
  const studentId = resolveReportStudentId({
    role: user?.role,
    userId: user?.id,
    childIds: children.map((child) => child.id),
    childrenResolved: childrenReady,
    current: selectedStudentId,
  });

  useEffect(() => {
    if (user?.role !== "parent") return;
    let cancelled = false;
    void fetchMyChildren()
      .then((items) => {
        if (cancelled) return;
        // Pending links (verifiedAt=null) cannot open a report card, so only
        // verified children are offered here.
        setChildren(
          items
            .filter((item) => item.profile.linkVerified)
            .map((item) => ({ id: item.id, fullName: item.profile.fullName })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setError("بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.");
        }
      })
      .finally(() => {
        if (!cancelled) setChildrenReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.role, reloadKey]);

  const reload = useCallback(async () => {
    if (!studentId) return;
    const range = rangeFor(period);
    const [nextCard, nextEstimate] = await Promise.all([
      getReportCard(studentId, range),
      user?.role === "parent" ? Promise.resolve(null) : getRankEstimate().catch(() => null),
    ]);
    setCard(nextCard);
    setEstimate(nextEstimate ?? nextCard.rank ?? null);
  }, [studentId, period, user?.role]);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "بارگذاری کارنامه ناموفق بود. دوباره تلاش کنید.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, reload, reloadKey]);

  const retry = useCallback(() => {
    setError(null);
    setReloadKey((key) => key + 1);
  }, []);

  if (!user || (isParent && !childrenReady)) {
    return (
      <DashboardPage>
        <div className="h-64 animate-pulse rounded-2xl bg-soft/40" role="status" />
      </DashboardPage>
    );
  }

  // #117: a parent without a usable child sees a clear empty state and no
  // report request is sent (the backend would answer FORBIDDEN otherwise).
  if (isParent && children.length === 0) {
    return (
      <DashboardPage>
        {error ? (
          <ErrorState message={error} onRetry={retry} />
        ) : (
          <DashboardPanel padding="p-8" className="mx-auto max-w-lg text-center">
            <p className="font-bold">هنوز فرزندی به حساب شما متصل نیست.</p>
            <p className="mt-2 text-sm leading-7 text-muted-fg">
              کد دعوت دانش‌آموز را در پروفایل وارد کنید؛ پس از تأیید او،
              کارنامه‌اش اینجا نمایش داده می‌شود.
            </p>
            <Link href="/profile" className="btn-primary mt-5 inline-flex">
              پروفایل و کد دعوت
            </Link>
          </DashboardPanel>
        )}
      </DashboardPage>
    );
  }

  if (loading) {
    return (
      <DashboardPage>
        <div className="h-64 animate-pulse rounded-2xl bg-soft/40" role="status" />
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="پیشرفت تحصیلی"
        title="کارنامه من"
        description="گزارش غیررسمی از آزمون‌ها و مطالعه ثبتشده شما در بازه انتخابی."
        action={
          card && studentId ? (
            <ReportPdfButton studentId={studentId} period={rangeFor(period)} />
          ) : null
        }
      />

      {error ? (
        <ErrorState
          message={error}
          onRetry={retry}
          className="mt-4"
        />
      ) : null}

      <div className="mt-5 flex flex-wrap gap-3">
        {isParent && children.length > 0 ? (
          <select
            aria-label="انتخاب فرزند"
            value={studentId ?? ""}
            onChange={(event) => setSelectedStudentId(event.target.value)}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-sm"
          >
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.fullName}
              </option>
            ))}
          </select>
        ) : null}
        <div className="flex gap-2" role="group" aria-label="بازه زمانی">
          {(["term", "30", "90"] as Period[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                period === value
                  ? "border-primary bg-primary/10 text-primary-deep"
                  : "border-border"
              }`}
            >
              {value === "term" ? "ترم جاری" : value === "30" ? "۳۰ روز" : "۹۰ روز"}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <RankEstimateCard estimate={estimate} />
      </div>

      <DashboardPanel className="mt-4">
        {card ? (
          <>
            <p className="mb-3 text-xs text-muted-fg">
              {formatFaDate(card.period.from)} تا {formatFaDate(card.period.to)}
            </p>
            <ReportCardTable card={card} />
          </>
        ) : (
          <p className="text-sm text-muted-fg">کارنامه‌ای برای نمایش وجود ندارد.</p>
        )}
      </DashboardPanel>
    </DashboardPage>
  );
}
