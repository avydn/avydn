"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Inbox } from "lucide-react";
import { DashboardPanel, PanelHeader } from "@/components/dashboard/ui";
import { WIDGET_LABELS, type WidgetId } from "@/lib/desktop/types";

export type WidgetStatus = "ok" | "loading" | "error" | "empty";

type WidgetShellProps = {
  id: WidgetId;
  title?: string;
  description?: string;
  href?: string;
  status?: WidgetStatus;
  onRetry?: () => void;
  delay?: number;
  className?: string;
  children?: ReactNode;
};

/**
 * One widget card: consistent header, deep link and loading/error/empty
 * states. A failing widget never blanks the rest of the desktop.
 */
export function WidgetShell({
  id,
  title,
  description,
  href,
  status = "ok",
  onRetry,
  delay = 0,
  className = "",
  children,
}: WidgetShellProps) {
  const label = title ?? WIDGET_LABELS[id];

  return (
    <DashboardPanel delay={delay} className={className}>
      <PanelHeader
        title={label}
        description={description}
        action={
          href ? (
            <Link
              href={href}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-fg transition hover:bg-soft/60 hover:text-foreground"
              aria-label={`رفتن به ${label}`}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : undefined
        }
      />

      {status === "loading" ? (
        <div
          className="skeleton-block h-24 rounded-xl"
          role="status"
          aria-label={`در حال بارگذاری ${label}`}
        />
      ) : null}

      {status === "error" ? (
        <div
          role="alert"
          className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-soft/20 px-3 py-4 text-center"
        >
          <AlertTriangle className="h-5 w-5 text-danger" aria-hidden />
          <p className="text-sm font-bold">بارگذاری این بخش ناموفق بود.</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="btn-secondary btn-compact"
            >
              تلاش دوباره
            </button>
          ) : null}
        </div>
      ) : null}

      {status === "empty" ? (
        <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-soft/20 px-3 py-4 text-center">
          <Inbox className="h-5 w-5 text-muted-fg" aria-hidden />
          <p className="text-sm text-muted-fg">هنوز داده‌ای برای نمایش نیست.</p>
        </div>
      ) : null}

      {status === "ok" ? children : null}
    </DashboardPanel>
  );
}
