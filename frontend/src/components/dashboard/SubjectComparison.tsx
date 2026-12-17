"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Equal } from "lucide-react";
import { SUBJECTS, type SubjectId } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import type { SubjectScore } from "@/lib/dashboard/types";

type SubjectComparisonProps = {
  scores: SubjectScore[];
  /** Parent copy talks about the child; student copy is second-person. */
  audience?: "student" | "parent";
  className?: string;
};

function subjectLabel(subject: SubjectId) {
  return SUBJECTS.find((s) => s.id === subject)?.label ?? subject;
}

function deltaCopy(delta: number) {
  if (delta > 0) return `${delta} بالاتر`;
  if (delta < 0) return `${Math.abs(delta)} پایین‌تر`;
  return "هم‌سطح میانگین";
}

export function SubjectComparison({
  scores,
  audience = "student",
  className = "",
}: SubjectComparisonProps) {
  const reduceMotion = useReducedMotion();
  const isParent = audience === "parent";

  const ranked = useMemo(
    () =>
      [...scores].sort((a, b) => {
        const da = a.score - a.peerAverage;
        const db = b.score - b.peerAverage;
        return db - da;
      }),
    [scores],
  );

  const aheadCount = scores.filter((s) => s.score > s.peerAverage).length;
  const behindCount = scores.filter((s) => s.score < s.peerAverage).length;

  const summary = isParent
    ? aheadCount > behindCount
      ? `در ${toFaDigits(aheadCount)} درس از میانگین هم‌پایه جلوتر است`
      : behindCount > aheadCount
        ? `در ${toFaDigits(behindCount)} درس جای پیشرفت دارد`
        : "نزدیک به میانگین هم‌پایه است"
    : aheadCount > behindCount
      ? `در ${toFaDigits(aheadCount)} درس از میانگین هم‌پایه جلوتری`
      : behindCount > aheadCount
        ? `در ${toFaDigits(behindCount)} درس جای پیشرفت داری`
        : "نزدیک به میانگین هم‌پایه‌ات هستی";

  return (
    <section
      className={`dash-panel relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-surface/92 shadow-[var(--shadow-card)] ${className}`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wide text-primary-deep">سیگنال درسی</p>
          <h2 className="text-base font-extrabold">مقایسه درسی</h2>
          <p className="mt-0.5 text-xs leading-5 text-muted-fg">{summary}</p>
        </div>
        <ul className="hidden shrink-0 flex-col gap-1.5 text-[11px] font-semibold text-muted-fg sm:flex">
          <li className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-4 rounded-full bg-gradient-to-l from-primary to-primary-deep"
              aria-hidden
            />
            {isParent ? "نمره فرزند" : "نمره تو"}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-night" aria-hidden />
            میانگین هم‌پایه
          </li>
        </ul>
      </header>

      <ol className="min-h-0 flex-1 divide-y divide-border/50 px-2 py-1">
        {ranked.map((item, index) => {
          const delta = item.score - item.peerAverage;
          const ahead = delta > 0;
          const tied = delta === 0;
          const barWidth = Math.min(100, Math.max(0, item.score));
          const peerPos = Math.min(100, Math.max(0, item.peerAverage));

          return (
            <li key={item.subject}>
              <article className="rounded-xl px-2 py-2.5 transition-colors duration-200 hover:bg-soft/35 sm:px-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-[10px] font-bold tabular-nums text-muted-fg/80">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3 className="truncate text-sm font-extrabold tracking-tight">
                        {subjectLabel(item.subject)}
                      </h3>
                    </div>
                    <p
                      className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold ${
                        tied
                          ? "text-muted-fg"
                          : ahead
                            ? "text-primary-deep"
                            : "text-accent"
                      }`}
                    >
                      {tied ? (
                        <Equal className="h-3 w-3" aria-hidden />
                      ) : ahead ? (
                        <ArrowUpRight className="h-3 w-3" aria-hidden />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" aria-hidden />
                      )}
                      {deltaCopy(delta)}
                    </p>
                  </div>

                  <div className="shrink-0 text-end">
                    <p
                      className="font-display text-xl font-bold leading-none tracking-tight tabular-nums"
                      dir="ltr"
                    >
                      {toFaDigits(item.score)}
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-fg">
                      میانگین{" "}
                      <span className="font-bold tabular-nums" dir="ltr">
                        {toFaDigits(item.peerAverage)}
                      </span>
                    </p>
                  </div>
                </div>

                <div
                  className="relative mt-2 h-2.5 w-full overflow-visible rounded-full bg-soft"
                  role="img"
                  aria-label={`${subjectLabel(item.subject)}: نمره ${toFaDigits(item.score)}، میانگین هم‌پایه ${toFaDigits(item.peerAverage)}`}
                >
                  <motion.div
                    className="absolute inset-y-0 start-0 rounded-full bg-gradient-to-l from-primary via-primary to-primary-deep"
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${barWidth}%` }}
                    transition={{
                      duration: 0.6,
                      delay: index * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                  <div
                    className="absolute top-1/2 z-10 -translate-y-1/2"
                    style={{ insetInlineStart: `calc(${peerPos}% - 5px)` }}
                  >
                    <span className="block h-2.5 w-2.5 rounded-full border border-border bg-night shadow-[0_0_0_2px_var(--color-surface)]" />
                    <span className="sr-only">میانگین هم‌پایه: {toFaDigits(item.peerAverage)}</span>
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
