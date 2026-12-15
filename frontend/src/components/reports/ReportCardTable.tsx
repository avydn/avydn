"use client";

import { toFaDigits } from "@/lib/calendar/jalali";
import type { ReportCard } from "@/lib/reports/types";

const TREND_LABELS = { up: "رو به رشد", down: "کاهش", flat: "پایدار" };

export function ReportCardTable({ card }: { card: ReportCard }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-border/70 p-4">
        <h3 className="text-sm font-extrabold">آزمونها</h3>
        {card.exams.length === 0 ? (
          <p className="mt-3 text-xs text-muted-fg">
            آزمونی در این بازه ثبت نشده است.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60">
            {card.exams.map((exam) => (
              <li key={exam.attemptId} className="flex items-center justify-between gap-2 py-2 text-xs">
                <span className="min-w-0 truncate font-bold">{exam.title}</span>
                <span className="shrink-0 font-extrabold text-primary-deep" dir="ltr">
                  {toFaDigits(exam.percent)}٪
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 p-4">
        <h3 className="text-sm font-extrabold">درسها</h3>
        {card.subjects.length === 0 ? (
          <p className="mt-3 text-xs text-muted-fg">دادهای برای نمایش وجود ندارد.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60">
            {card.subjects.map((subject) => (
              <li key={subject.subject} className="flex items-center justify-between gap-2 py-2 text-xs">
                <span className="min-w-0 truncate font-bold">{subject.subject}</span>
                <span className="shrink-0 text-muted-fg">
                  {toFaDigits(subject.averagePercent)}٪ · {TREND_LABELS[subject.trend]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 p-4">
        <h3 className="text-sm font-extrabold">مطالعه</h3>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div>
            <dt className="text-muted-fg">مجموع</dt>
            <dd className="mt-1 font-extrabold" dir="ltr">
              {toFaDigits(card.study.totalMinutes)} دقیقه
            </dd>
          </div>
          <div>
            <dt className="text-muted-fg">میانگین روزانه</dt>
            <dd className="mt-1 font-extrabold" dir="ltr">
              {toFaDigits(card.study.dailyAverage)} دقیقه
            </dd>
          </div>
          <div>
            <dt className="text-muted-fg">روزهای فعال</dt>
            <dd className="mt-1 font-extrabold" dir="ltr">
              {toFaDigits(card.study.activeDays)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-border/70 p-4">
        <h3 className="text-sm font-extrabold">نقاط قوت و ضعف</h3>
        <p className="mt-3 text-xs leading-6">
          <span className="font-bold text-primary-deep">قوت: </span>
          {card.topics.strong.join("، ") || "—"}
        </p>
        <p className="mt-1 text-xs leading-6">
          <span className="font-bold text-rose-600">ضعف: </span>
          {card.topics.weak.join("، ") || "—"}
        </p>
      </section>
    </div>
  );
}
