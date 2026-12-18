"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { toFaDigits } from "@/lib/calendar/jalali";

export const easeOut = [0.22, 1, 0.36, 1] as const;

export const pageShellClass =
  "mx-auto w-full max-w-[90rem] min-w-0 px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6";

export function timeGreeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "شب بخیر";
  if (hour < 12) return "صبح بخیر";
  if (hour < 17) return "ظهر بخیر";
  if (hour < 21) return "عصر بخیر";
  return "شب بخیر";
}

export function DashboardPage({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${pageShellClass} ${className}`}>{children}</div>;
}

type PanelProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  hover?: boolean;
  padding?: string;
} & Omit<HTMLMotionProps<"section">, "children">;

export function DashboardPanel({
  children,
  className = "",
  delay = 0,
  hover = false,
  padding = "p-4",
  ...rest
}: PanelProps) {
  const reduce = useReducedMotion();

  return (
    <motion.section
      className={`dash-panel relative overflow-hidden rounded-2xl border border-border/70 bg-surface/92 shadow-[var(--shadow-card)] ${padding} ${
        hover ? "dash-panel-hover" : ""
      } ${className}`}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: easeOut }}
      {...rest}
    >
      {children}
    </motion.section>
  );
}

export function PageHero({
  kicker,
  title,
  description,
  action,
  meta,
}: {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {kicker ? (
          <p className="text-[11px] font-bold tracking-wide text-primary-deep">{kicker}</p>
        ) : null}
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-fg">{description}</p>
        ) : null}
        {meta}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function PanelHeader({
  kicker,
  title,
  description,
  icon: Icon,
  action,
}: {
  kicker?: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <header className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        {kicker ? (
          <p className="text-[11px] font-bold tracking-wide text-primary-deep">{kicker}</p>
        ) : null}
        <h2 className="inline-flex items-center gap-2 text-base font-extrabold tracking-tight">
          {Icon ? <Icon className="h-4 w-4 text-primary-deep" aria-hidden /> : null}
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-xs leading-5 text-muted-fg">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

/**
 * Numeric display for scores, counters and timers. Owns the numeric font
 * choice (Vazirmatn + tabular figures) so callers only add size/weight.
 * Persian digits by default; pass `latin` for Latin-digit output.
 */
export function AnimatedNumber({
  value,
  duration = 900,
  latin = false,
  className = "",
}: {
  value: number;
  duration?: number;
  latin?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduce]);

  const shown = reduce ? value : display;
  return (
    <span className={`font-sans tabular-nums ${className}`}>
      {latin ? String(shown) : toFaDigits(shown)}
    </span>
  );
}

export function ScoreRing({
  value,
  size = 88,
  label,
}: {
  value: number;
  size?: number;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const stroke = size < 96 ? 7 : 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`ring-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-primary)" />
            <stop offset="100%" stopColor="var(--color-primary-deep)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-soft)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#ring-${uid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - clamped / 100) }}
          transition={{ duration: 1.05, delay: 0.15, ease: easeOut }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <AnimatedNumber
          value={clamped}
          className={`font-bold leading-none ${size < 90 ? "text-lg" : "text-xl"}`}
        />
        {label ? (
          <span className="mt-0.5 text-[10px] font-semibold text-muted-fg">{label}</span>
        ) : null}
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  suffix,
  hint,
  icon: Icon,
  tone = "primary",
  delay = 0,
  className = "",
}: {
  label: string;
  value: number;
  suffix?: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: "primary" | "accent" | "muted";
  delay?: number;
  className?: string;
}) {
  const toneClass =
    tone === "accent"
      ? "from-accent/20 to-accent/5 text-[#c45a20] dark:text-[#ffb088]"
      : tone === "muted"
        ? "from-muted-fg/15 to-transparent text-muted-fg"
        : "from-primary/20 to-primary/5 text-primary-deep";

  return (
    <DashboardPanel delay={delay} padding="px-3.5 py-3" className={`h-full ${className}`}>
      <div className="flex h-full items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${toneClass}`}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-muted-fg">{label}</p>
          <p className="mt-0.5 flex items-baseline gap-1.5 font-sans text-2xl font-bold leading-none tracking-tight">
            <AnimatedNumber value={value} />
            {suffix}
          </p>
          {hint ? <div className="mt-1 text-[11px] font-medium text-muted-fg">{hint}</div> : null}
        </div>
      </div>
    </DashboardPanel>
  );
}

export function DashboardMessage({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <DashboardPage>
      <DashboardPanel
        hover={false}
        padding="px-5 py-10 sm:px-8"
        className="mx-auto max-w-lg text-center"
      >
        <p className="font-extrabold text-foreground">{title}</p>
        {body ? <p className="mt-2 text-sm leading-7 text-muted-fg">{body}</p> : null}
        {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
      </DashboardPanel>
    </DashboardPage>
  );
}

export function DashboardSkeleton({ label }: { label: string }) {
  return (
    <DashboardPage>
      <div className="flex flex-col gap-3" role="status" aria-label={label}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-12">
          <div className="skeleton-block h-[5.5rem] rounded-2xl sm:col-span-2 lg:col-span-4 xl:col-span-4" />
          <div className="skeleton-block h-[5.5rem] rounded-2xl xl:col-span-2" />
          <div className="skeleton-block h-[5.5rem] rounded-2xl xl:col-span-2" />
          <div className="skeleton-block h-[5.5rem] rounded-2xl xl:col-span-2" />
          <div className="skeleton-block h-[5.5rem] rounded-2xl xl:col-span-2" />
        </div>
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="skeleton-block h-64 rounded-2xl lg:col-span-7" />
          <div className="skeleton-block h-64 rounded-2xl lg:col-span-5" />
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="skeleton-block h-56 rounded-2xl" />
          <div className="skeleton-block h-56 rounded-2xl" />
          <div className="skeleton-block h-56 rounded-2xl" />
        </div>
        <p className="text-center text-sm text-muted-fg">{label}</p>
      </div>
    </DashboardPage>
  );
}
