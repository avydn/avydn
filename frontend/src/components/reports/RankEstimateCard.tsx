"use client";

import Link from "next/link";
import { Info, Sparkles } from "lucide-react";
import { toFaDigits } from "@/lib/calendar/jalali";
import type { RankEstimate } from "@/lib/reports/types";

const FACTOR_LABELS: Record<string, string> = {
  exam_accuracy: "درستی آزمون‌ها",
  topic_coverage: "پوشش مباحث",
  study_consistency: "تداوم مطالعه",
};

const CONFIDENCE_LABELS = {
  low: "کم",
  medium: "متوسط",
  high: "بالا",
};

export function RankEstimateCard({ estimate }: { estimate: RankEstimate | null }) {
  if (!estimate || !estimate.enabled) {
    const reason = estimate?.reason;
    return (
      <div className="rounded-2xl border border-border/70 bg-soft/30 p-5">
        <p className="text-sm font-extrabold">تخمین رتبه در دسترس نیست</p>
        <p className="mt-2 text-xs leading-6 text-muted-fg">
          {reason === "disabled"
            ? "این قابلیت در تنظیمات سرویس خاموش است."
            : "برای نمایش تخمین، حداقل ۳ آزمون و ۵ روز مطالعه ثبت کنید."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold text-primary-deep">
          <Link href="/exams" className="rounded-xl bg-surface px-3 py-2">
            رفتن به آزمون‌ها
          </Link>
          <Link href="/study" className="rounded-xl bg-surface px-3 py-2">
            ثبت مطالعه
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border/70 bg-gradient-to-br from-primary/10 to-transparent p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-extrabold">
          <Sparkles className="h-4 w-4 text-primary-deep" aria-hidden />
          تخمین تراز و رتبه
        </p>
        <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-extrabold text-primary-deep">
          اطمینان {CONFIDENCE_LABELS[estimate.confidence]}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="تراز تخمینی" value={toFaDigits(estimate.traz)} />
        <Stat
          label="بازه تراز"
          value={`${toFaDigits(estimate.trazRange[0])}–${toFaDigits(estimate.trazRange[1])}`}
        />
        <Stat label="رتبه تخمینی" value={toFaDigits(estimate.rank)} />
        <Stat label="درصد هم\u200cپایه‌ها" value={`${toFaDigits(estimate.percentile)}٪`} />
      </div>

      <div className="space-y-2">
        {estimate.factors.map((factor) => (
          <div key={factor.id} className="flex items-center gap-3 text-xs">
            <span className="w-28 shrink-0 font-bold">
              {FACTOR_LABELS[factor.id] ?? factor.id}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${Math.min(100, factor.value)}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-end font-bold" dir="ltr">
              {toFaDigits(factor.value)}%
            </span>
          </div>
        ))}
      </div>

      <p role="note" className="flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-xs leading-6 text-warning-deep">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {estimate.disclaimer} تخمین بر اساس {toFaDigits(estimate.sample.attempts)} آزمون و {toFaDigits(estimate.sample.studyDays)} روز مطالعه و {toFaDigits(estimate.cohortSize)} هم\u200cپایه است.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface/70 p-3">
      <p className="text-[11px] font-semibold text-muted-fg">{label}</p>
      <p className="mt-1 font-display text-lg font-extrabold text-primary-deep" dir="ltr">
        {value}
      </p>
    </div>
  );
}
