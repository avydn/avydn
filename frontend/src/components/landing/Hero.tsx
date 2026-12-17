"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  BookOpenCheck,
  MessageCircle,
  Waves,
} from "lucide-react";

export function Hero() {
  const reduce = useReducedMotion();

  return (
    <section
      id="top"
      className="relative isolate overflow-hidden px-3 pb-8 pt-4 sm:px-4"
      aria-labelledby="hero-brand"
    >
      <div className="mesh-night relative min-h-[min(92svh,880px)] overflow-hidden rounded-[2rem] text-white shadow-[var(--shadow-lift)] sm:rounded-[2.5rem]">
        <Constellation reduce={!!reduce} />

        <div className="pointer-events-none absolute -start-20 top-10 h-64 w-64 rounded-full bg-primary/30 blur-3xl pulse-glow" />
        <div className="pointer-events-none absolute -end-16 bottom-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl pulse-glow" />

        <div className="relative z-10 mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-8 lg:py-20">
          <div className="max-w-xl">
            <motion.p
              id="hero-brand"
              initial={reduce ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.05 }}
              className="font-display text-[clamp(3.2rem,9vw,5.8rem)] font-extrabold leading-[0.9] tracking-tight"
            >
              Novis
            </motion.p>

            <motion.p
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="mt-3 text-lg font-semibold text-teal-200 sm:text-xl"
            >
              نوویس
            </motion.p>

            <motion.h1
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.2 }}
              className="mt-6 text-[clamp(1.25rem,3vw,1.85rem)] font-bold leading-snug text-white"
            >
              معلم خصوصی هوشمند، دقیقاً مطابق کتاب درسی شما
            </motion.h1>

            <motion.p
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.28 }}
              className="mt-4 max-w-md text-base leading-8 text-white/70 sm:text-lg"
            >
              از پایه اول تا دوازدهم، مطابق کتاب درسی وزارت — راهنمایی سقراطی برای دانش‌آموز، گزارش شفاف برای ولی، و ابزار‌های سریع برای معلم و مدرسه.
            </motion.p>

            <motion.div
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.36 }}
              className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center"
            >
              <Link href="/register" className="btn-accent w-full justify-center sm:w-auto">
                شروع رایگان
                <ArrowLeft className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href="#features"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/15 sm:w-auto"
              >
                <Waves className="h-4 w-4" aria-hidden />
                کشف قابلیت‌ها
              </a>
            </motion.div>
          </div>

          <motion.div
            initial={reduce ? false : { opacity: 0, x: -24, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative"
            aria-hidden="true"
          >
            <TutorPreview />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function TutorPreview() {
  return (
    <div className="float-y relative mx-auto w-full max-w-md">
      <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-primary/40 via-transparent to-accent/30 blur-2xl" />
      <div className="glass-dark relative overflow-hidden rounded-[1.75rem] p-4 shadow-[0_30px_80px_rgba(0,0,0,0.35)] sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/30 text-teal-100">
              <MessageCircle className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">جلسه ریاضی · پایه چهارم</p>
              <p className="text-xs text-white/55">معلم هوشمند فعال</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            آنلاین
          </span>
        </div>

        <div className="space-y-3">
          <div className="ms-auto max-w-[88%] rounded-2xl rounded-es-md bg-white/10 px-3.5 py-3 text-sm leading-7 text-white/90">
            جمع و تفریق کسر‌ها رو از کجا باید شروع کنم؟
          </div>
          <div className="max-w-[92%] rounded-2xl rounded-ee-md bg-gradient-to-l from-primary/40 to-primary/20 px-3.5 py-3 text-sm leading-7 text-white">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-teal-100">
              <BookOpenCheck className="h-3.5 w-3.5" />
              Novis
            </span>
            اول بگو صورت و مخرج هر کسر چی نوشته؟ قدم‌به‌قدم جلو می‌رویم — جواب آماده نیست.
          </div>
          <div className="ms-auto max-w-[70%] rounded-2xl rounded-es-md bg-white/10 px-3.5 py-3 text-sm leading-7 text-white/90">
            یکی ۲ روی ۳ است و یکی ۱ روی ۶…
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
          <span className="text-sm text-white/40">سوالت را بنویس…</span>
          <span className="ms-auto flex h-8 w-8 items-center justify-center rounded-full bg-accent text-night">
            <ArrowLeft className="h-4 w-4" />
          </span>
        </div>
      </div>
    </div>
  );
}

function Constellation({ reduce }: { reduce: boolean }) {
  const nodes = [
    { cx: 12, cy: 28 },
    { cx: 28, cy: 18 },
    { cx: 46, cy: 32 },
    { cx: 62, cy: 16 },
    { cx: 78, cy: 38 },
    { cx: 88, cy: 22 },
  ];

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="pathGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#2DD4BF" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#FF8A4C" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <motion.path
        d="M12 28 C 22 10, 34 40, 46 32 S 70 8, 88 22"
        fill="none"
        stroke="url(#pathGrad)"
        strokeWidth="0.35"
        strokeDasharray="1.2 1"
        initial={reduce ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.8, ease: "easeOut", delay: 0.3 }}
      />
      {nodes.map((n, i) => (
        <motion.circle
          key={`${n.cx}-${n.cy}`}
          cx={n.cx}
          cy={n.cy}
          r="0.7"
          fill={i % 2 === 0 ? "#2DD4BF" : "#FF8A4C"}
          initial={reduce ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.45 + i * 0.1, type: "spring", stiffness: 220, damping: 16 }}
        />
      ))}
    </svg>
  );
}
