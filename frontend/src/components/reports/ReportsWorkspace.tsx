"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import type { RankEstimate, ReportCard } from "@/lib/reports/types";
import { formatFaDate } from "@/lib/calendar/jalali";
import {
  loadReportForStudent,
  planReportsWorkspace,
} from "@/lib/reports/workspace-plan";
import {
  beginReportRequest,
  invalidateReportRequests,
  isCurrentReportRequest,
} from "@/lib/reports/reload";
import {
  DashboardMessage,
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
  const [childrenError, setChildrenError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // #250: latest report request wins. The seq is captured before the await and
  // checked before every setter, so a response for a previous period/child can
  // never overwrite the newest one (or write after unmount).
  const reportRequestRef = useRef(0);

  // #204: one plan decides the selector value, the report request id and the
  // empty state, so they can never disagree. A parent only ever gets an id
  // from the resolved children list, never their own id.
  const plan = planReportsWorkspace({
    role: user?.role,
    userId: user?.id,
    childIds: children.map((child) => child.id),
    childrenResolved: childrenReady,
    current: selectedStudentId,
  });
  const requestStudentId = plan.requestStudentId;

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
          setChildrenError("بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.");
        }
      })
      .finally(() => {
        if (!cancelled) setChildrenReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.role, reloadKey]);

  useEffect(() => {
    if (!requestStudentId) return;
    const requestId = beginReportRequest(reportRequestRef);
    const isCurrent = () => isCurrentReportRequest(reportRequestRef, requestId);
    void loadReportForStudent(requestStudentId, rangeFor(period), user?.role)
      .then((result) => {
        if (!isCurrent() || !result) return;
        setCard(result.card);
        setEstimate(result.estimate);
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return;
        setError(
          err instanceof Error
            ? err.message
            : "بارگذاری کارنامه ناموفق بود. دوباره تلاش کنید.",
        );
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
    return () => {
      invalidateReportRequests(reportRequestRef);
    };
  }, [requestStudentId, period, user?.role, reloadKey]);

  const retry = useCallback(() => {
    setError(null);
    setChildrenError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }, []);

  const selectChild = useCallback(
    (id: string) => {
      if (id === requestStudentId) return;
      // #204: the effect reloads with the new id; dropping the previous
      // child's card and error keeps the selector and report in agreement.
      setSelectedStudentId(id);
      setError(null);
      setCard(null);
      setEstimate(null);
      setLoading(true);
    },
    [requestStudentId],
  );

  const selectPeriod = useCallback(
    (next: Period) => {
      if (next === period) return;
      setPeriod(next);
      setError(null);
      setCard(null);
      setEstimate(null);
      setLoading(true);
    },
    [period],
  );

  if (!user || plan.loadingChildren) {
    return (
      <DashboardPage>
        <div className="h-64 animate-pulse rounded-2xl bg-soft/40" role="status" />
      </DashboardPage>
    );
  }

  // #204: a parent without a usable child gets an explicit empty state (with a
  // retry when the children list itself failed) and no report request at all.
  if (isParent && plan.emptyState === "no-children") {
    return (
      <DashboardMessage
        title={
          childrenError
            ? "بارگذاری فرزندان ناموفق بود."
            : "هنوز فرزندی به حساب شما متصل نیست."
        }
        body={
          childrenError
            ? "ارتباط با سرور برقرار نشد. دوباره تلاش کنید یا بعداً سر بزنید."
            : "کد دعوت دانش‌آموز را در پروفایل وارد کنید؛ پس از تأیید او، کارنامه‌اش اینجا نمایش داده می‌شود."
        }
        action={
          <div className="flex flex-col items-center gap-3">
            <Link href="/profile" className="btn-primary inline-flex">
              پروفایل و کد دعوت
            </Link>
            {childrenError ? (
              <button
                type="button"
                onClick={retry}
                className="min-h-11 text-sm font-bold text-primary-deep"
              >
                تلاش دوباره
              </button>
            ) : null}
          </div>
        }
      />
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="پیشرفت تحصیلی"
        title="کارنامه من"
        description="گزارش غیررسمی از آزمون‌ها و مطالعه ثبتشده شما در بازه انتخابی."
        action={
          card && requestStudentId ? (
            // #250: the PDF must cover exactly the period of the card on
            // screen, not a freshly recomputed range that could drift.
            <ReportPdfButton
              studentId={requestStudentId}
              period={{ from: card.period.from, to: card.period.to }}
            />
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
            value={requestStudentId ?? ""}
            onChange={(event) => selectChild(event.target.value)}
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
              onClick={() => selectPeriod(value)}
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

      {loading ? (
        <DashboardPanel className="mt-4">
          <p className="text-sm text-muted-fg" role="status">
            در حال بارگذاری کارنامه…
          </p>
        </DashboardPanel>
      ) : (
        <>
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
        </>
      )}
    </DashboardPage>
  );
}
