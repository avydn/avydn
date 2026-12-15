"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="mesh-light flex min-h-full flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-3 py-10 sm:px-4 sm:py-14">
        <div className="mb-8 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-w-0 items-center gap-2.5 self-start transition hover:opacity-90"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-deep text-on-primary shadow-[0_8px_20px_rgba(13,148,136,0.35)]">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col leading-none">
              <span className="font-display text-xl font-bold tracking-tight">Novis</span>
              <span className="mt-0.5 text-[11px] font-medium text-muted-fg">نوویس</span>
            </span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="rounded-[1.75rem] border border-border/80 bg-surface/90 p-5 shadow-[var(--shadow-lift)] backdrop-blur-sm sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[1.65rem]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-7 text-muted-fg sm:text-base">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>

        {footer ? <div className="mt-5 text-center text-sm text-muted-fg">{footer}</div> : null}
      </div>
    </div>
  );
}
