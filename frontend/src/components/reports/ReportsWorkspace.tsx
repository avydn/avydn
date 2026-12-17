"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { fetchMyChildren } from "@/lib/api/profile";
import { getRankEstimate, getReportCard } from "@/lib/api/reports";
import type { RankEstimate, ReportCard } from "@/lib/reports/types";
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
  const [studentId, setStudentId] = useState<string | null>(null);
  const [children, setChildren] = useState<Array<{ id: string; fullName: string }>>([]);
  const [period, setPeriod] = useState<Period>("term");
  const [card, setCard] = useState<ReportCard | null>(null);
  const [estimate, setEstimate] = useState<RankEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (user?.role !== "parent") return;
    let cancelled = false;
    void fetchMyChildren()
      .then((items) => {
        if (cancelled) return;
        setChildren(
          items.map((item) => ({ id: item.id, fullName: item.profile.fullName })),
        );
        setStudentId((current) => current ?? items[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setError("بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.role, reloadKey]);

  useEffect(() => {
    if (!user) return;
    void Promise.resolve().then(() => {
      setStudentId((current) => current ?? user.id);
    });
  }, [user]);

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
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
          className="mt-4"
        />
      ) : null}

      <div className="mt-5 flex flex-wrap gap-3">
        {user?.role === "parent" && children.length > 0 ? (
          <select
            aria-label="انتخاب فرزند"
            value={studentId ?? ""}
            onChange={(event) => setStudentId(event.target.value)}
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
              className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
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
            <p className="mb-3 text-xs text-muted-fg">{card.period.label}</p>
            <ReportCardTable card={card} />
          </>
        ) : (
          <p className="text-sm text-muted-fg">کارنامه‌ای برای نمایش وجود ندارد.</p>
        )}
      </DashboardPanel>
    </DashboardPage>
  );
}
