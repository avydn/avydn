"use client";

import { ChevronLeft, ChevronRight, Pencil, Timer, Trash2 } from "lucide-react";
import { toFaDigits } from "@/lib/calendar/jalali";
import { getSubjectLabel } from "@/lib/curriculum";
import type { SubjectId } from "@/lib/auth/types";
import { formatFaDay, formatMinutes } from "@/lib/tasks/types";
import {
  FOCUS_LABELS,
  SOURCE_LABELS,
  type StudySession,
  type StudySessionList,
} from "@/lib/study/types";
import { isoToTehranParts } from "@/lib/study/time";
import { DashboardPanel, PanelHeader } from "@/components/dashboard/ui";

export function SessionList({
  list,
  onEdit,
  onDelete,
  onPage,
}: {
  list: StudySessionList;
  onEdit: (session: StudySession) => void;
  onDelete: (session: StudySession) => void;
  onPage: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(list.total / list.pageSize));

  return (
    <DashboardPanel className="mt-3" delay={0.15}>
      <PanelHeader
        icon={Timer}
        title="جلسات ثبتشده"
        description={`${toFaDigits(list.total)} جلسه · ${formatMinutes(list.totalMinutes)}`}
      />
      {list.items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-fg">
          هنوز جلسه‌ای ثبت نشده است. با زمانسنج یا فرم دستی شروع کنید.
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {list.items.map((session) => {
            const start = isoToTehranParts(session.startedAt);
            return (
              <li
                key={session.id}
                className="flex items-start gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold">
                    {getSubjectLabel(session.subject as SubjectId)}
                    {session.topic ? ` — ${session.topic}` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-fg">
                    {formatFaDay(start.dayKey)} · {toFaDigits(start.time)} ·{" "}
                    {formatMinutes(session.durationMinutes)} ·{" "}
                    {SOURCE_LABELS[session.source]}
                    {session.focusScore
                      ? ` · تمرکز ${FOCUS_LABELS[session.focusScore]}`
                      : ""}
                  </p>
                  {session.note ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-fg">
                      {session.note}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-muted-fg transition hover:bg-soft hover:text-primary-strong"
                  onClick={() => onEdit(session)}
                  aria-label="ویرایش جلسه"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-muted-fg transition hover:bg-soft hover:text-accent-ink"
                  onClick={() => onDelete(session)}
                  aria-label="حذف جلسه"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 ? (
        <div className="mt-3 flex items-center justify-center gap-3 border-t border-border/60 pt-3">
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-border disabled:opacity-40"
            onClick={() => onPage(list.page - 1)}
            disabled={list.page <= 1}
            aria-label="صفحه قبل"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="text-sm font-bold">
            {toFaDigits(list.page)} / {toFaDigits(pageCount)}
          </span>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-border disabled:opacity-40"
            onClick={() => onPage(list.page + 1)}
            disabled={list.page >= pageCount}
            aria-label="صفحه بعد"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </DashboardPanel>
  );
}
