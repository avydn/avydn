"use client";

import { motion, useReducedMotion } from "framer-motion";
import { SUBJECTS, type SubjectId } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import type { SubjectScore, WeeklyPoint } from "@/lib/dashboard/types";
import { easeOut } from "./ui";

function label(subject: SubjectId) {
  return SUBJECTS.find((s) => s.id === subject)?.label ?? subject;
}

type ChartAudience = "student" | "parent";

type RadarChartProps = {
  scores: SubjectScore[];
  audience?: ChartAudience;
};

export function RadarChart({ scores, audience = "student" }: RadarChartProps) {
  const reduce = useReducedMotion();
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const levels = [0.25, 0.5, 0.75, 1];
  const n = Math.max(scores.length, 3);
  const angleStep = (Math.PI * 2) / n;

  function point(index: number, value: number) {
    const angle = -Math.PI / 2 + index * angleStep;
    const r = (value / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  }

  function polygon(values: number[]) {
    return values
      .map((v, i) => {
        const p = point(i, v);
        return `${p.x},${p.y}`;
      })
      .join(" ");
  }

  function shortLabel(subject: SubjectId) {
    const full = label(subject);
    return full.length > 10 ? `${full.slice(0, 9)}…` : full;
  }

  const studentPoly = polygon(scores.map((s) => s.score));
  const peerPoly = polygon(scores.map((s) => s.peerAverage));
  const studentHeader = audience === "parent" ? "نمره فرزند" : "نمره من";

  return (
    <figure className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="mx-auto h-auto w-full max-w-[280px]"
        aria-hidden
      >
        {levels.map((level) => (
          <polygon
            key={level}
            points={polygon(Array.from({ length: n }, () => level * 100))}
            fill="none"
            stroke="var(--color-border)"
            strokeWidth="1"
          />
        ))}
        {scores.map((_, index) => {
          const outer = point(index, 100);
          return (
            <line
              key={index}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--color-border)"
              strokeWidth="1"
            />
          );
        })}
        <motion.polygon
          points={peerPoly}
          fill="color-mix(in srgb, var(--color-muted-fg) 14%, transparent)"
          stroke="var(--color-muted-fg)"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.1, ease: easeOut }}
        />
        <motion.polygon
          points={studentPoly}
          fill="color-mix(in srgb, var(--color-primary) 22%, transparent)"
          stroke="var(--color-primary)"
          strokeWidth="2.25"
          initial={reduce ? false : { opacity: 0, scale: 0.86 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          transition={{ duration: 0.7, delay: 0.18, ease: easeOut }}
        />
        {scores.map((score, index) => {
          const tip = point(index, 118);
          const full = label(score.subject);
          return (
            <text
              key={score.subject}
              x={tip.x}
              y={tip.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-foreground text-[10px] font-bold sm:text-[11px]"
            >
              <title>{full}</title>
              {shortLabel(score.subject)}
            </text>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>نمره دروس و میانگین هم‌پایه</caption>
        <thead>
          <tr>
            <th scope="col">درس</th>
            <th scope="col">{studentHeader}</th>
            <th scope="col">میانگین هم‌پایه</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((score) => (
            <tr key={score.subject}>
              <th scope="row">{label(score.subject)}</th>
              <td>{toFaDigits(score.score)}</td>
              <td>{toFaDigits(score.peerAverage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-1.5 flex flex-wrap items-center justify-center gap-3 text-[11px] text-muted-fg">
        <span className="sr-only">
          مقایسه نمره هر درس با میانگین هم‌پایه؛ مقادیر در جدول جایگزین متن آمده است.
        </span>
        <span className="inline-flex items-center gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" aria-hidden />
          {audience === "parent" ? "عملکرد فرزند" : "عملکرد تو"}
        </span>
        <span className="inline-flex items-center gap-1.5" aria-hidden>
          <span
            className="h-2.5 w-2.5 rounded-sm border border-dashed border-muted-fg bg-muted-fg/20"
            aria-hidden
          />
          میانگین هم‌پایه
        </span>
      </figcaption>
    </figure>
  );
}

type LineChartProps = {
  points: WeeklyPoint[];
  audience?: ChartAudience;
};

export function LineChart({ points, audience = "student" }: LineChartProps) {
  const reduce = useReducedMotion();
  const width = 420;
  const height = 200;
  const padX = 28;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const min = 40;
  const max = 100;

  function xy(index: number, value: number) {
    const x = padX + (index / Math.max(points.length - 1, 1)) * innerW;
    const y = padY + (1 - (value - min) / (max - min)) * innerH;
    return { x, y };
  }

  function path(values: number[]) {
    return values
      .map((v, i) => {
        const p = xy(i, v);
        return `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`;
      })
      .join(" ");
  }

  const scores = points.map((p) => p.score);
  const studentPath = path(scores);
  const peerPath = path(points.map((p) => p.peerAverage));
  const first = xy(0, scores[0] ?? min);
  const last = xy(Math.max(points.length - 1, 0), scores[scores.length - 1] ?? min);
  const areaPath = `${studentPath} L ${last.x} ${padY + innerH} L ${first.x} ${padY + innerH} Z`;

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" aria-hidden>
        <defs>
          <linearGradient id="scoreArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padY + (1 - t) * innerH;
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="var(--color-border)"
              strokeWidth="1"
            />
          );
        })}
        <motion.path
          d={areaPath}
          fill="url(#scoreArea)"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.25, ease: easeOut }}
        />
        <motion.path
          d={peerPath}
          fill="none"
          stroke="var(--color-muted-fg)"
          strokeWidth="2"
          strokeDasharray="5 4"
          initial={reduce ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.9, ease: easeOut }}
        />
        <motion.path
          d={studentPath}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, delay: 0.12, ease: easeOut }}
        />
        {points.map((point, index) => {
          const p = xy(index, point.score);
          return (
            <g key={point.weekLabel}>
              <motion.circle
                cx={p.x}
                cy={p.y}
                r="4.5"
                fill="var(--color-primary)"
                initial={reduce ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.35 + index * 0.06, ease: easeOut }}
              />
              <text
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-muted-fg text-[10px] font-medium"
              >
                {point.weekLabel.replace("هفته ", "ه")}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>امتیاز هفتگی</caption>
        <thead>
          <tr>
            <th scope="col">هفته</th>
            <th scope="col">امتیاز</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.weekLabel}>
              <th scope="row">{point.weekLabel}</th>
              <td>{toFaDigits(point.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-1 text-center text-[11px] text-muted-fg">
        <span className="sr-only">روند هفتگی امتیاز؛ مقادیر در جدول جایگزین متن آمده است.</span>
        <span aria-hidden>
          خط ممتد: {audience === "parent" ? "فرزند" : "تو"} · خط‌چین: میانگین هم‌پایه (ناشناس)
        </span>
      </figcaption>
    </figure>
  );
}
