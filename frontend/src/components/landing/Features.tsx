"use client";

import { motion } from "framer-motion";
import {
  BellRing,
  BrainCircuit,
  ChartLine,
  ClipboardPen,
  type LucideIcon,
} from "lucide-react";
import { GRADE_COVERAGE_LABEL, GRADES } from "@/lib/curriculum";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const features: {
  title: string;
  body: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  {
    title: "معلم هوشمند (AI Tutor)",
    body: "پاسخ‌ها منطبق با کتاب رسمی وزارت برای پایه‌های اول تا دوازدهم؛ روند سقراطی که راهنمایی می‌کند، نه اینکه جواب آماده بدهد.",
    detail: `${GRADE_COVERAGE_LABEL} · کتب رسمی وزارت`,
    icon: BrainCircuit,
  },
  {
    title: "تحلیل پیشرفت درسی",
    body: "نقاط ضعف و قوت هر مبحث را ببینید، با میانگین هم‌پایه‌ها مقایسه کنید، و گزارش PDF بگیرید.",
    detail: "رادار · روند · گزارش هفتگی",
    icon: ChartLine,
  },
  {
    title: "نمای اولیاء",
    body: "وضعیت تحصیلی فرزند را از ابتدایی تا متوسطه دوم لحظه‌ای دنبال کنید و وقتی نیاز به توجه ویژه است، اعلان بگیرید.",
    detail: "داشبورد · اعلان هوشمند",
    icon: BellRing,
  },
  {
    title: "دستیار طرح‌درس معلم",
    body: "طرح‌درس، فعالیت کلاسی و پرسش ارزیابی برای همه پایه‌ها — هم‌راستا با اهداف کلی و جزئی برنامه درسی.",
    detail: "صرفه‌جویی زمان آماده‌سازی",
    icon: ClipboardPen,
  },
];

export function Features() {
  return (
    <section id="features" className="relative py-20 sm:py-24" aria-labelledby="features-heading">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2
            id="features-heading"
            className="max-w-xl text-3xl font-extrabold leading-snug text-foreground sm:text-4xl"
          >
            از سوال درسی تا دید مدیریتی
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-8 text-muted-fg sm:text-lg">
            پوشش کامل پایه‌های اول تا دوازدهم؛ هسته محصول روی یادگیری واقعی بنا شده و همان داده را برای ولی، معلم و مدرسه زنده می‌کند.
          </p>
        </Reveal>

        <Reveal delay={0.05}>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="پایه‌های پوشش">
            {GRADES.map((grade) => (
              <li
                key={grade.value}
                className="rounded-xl border border-border/80 bg-soft/50 px-3 py-1.5 text-xs font-bold text-primary-deep sm:text-sm"
              >
                {grade.label}
              </li>
            ))}
          </ul>
        </Reveal>

        <Stagger className="mt-12 grid gap-4 md:grid-cols-2" delay={0.08}>
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <StaggerItem key={feature.title}>
                <motion.article
                  whileHover={{ scale: 1.015 }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  className={`relative overflow-hidden rounded-3xl border border-border/70 bg-surface p-6 shadow-[0_12px_40px_rgba(5,47,46,0.05)] sm:p-7 ${
                    index === 0 ? "md:col-span-2 md:bg-gradient-to-l md:from-soft/40 md:to-surface" : ""
                  }`}
                >
                  <div className="pointer-events-none absolute -end-8 -top-8 h-32 w-32 rounded-full bg-primary/10 blur-2xl" />
                  <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                    <span className="icon-tile shrink-0">
                      <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="text-xl font-bold text-foreground">{feature.title}</h3>
                        <span className="text-sm font-semibold text-accent-ink">{feature.detail}</span>
                      </div>
                      <p className="mt-3 max-w-2xl text-base leading-8 text-muted-fg">{feature.body}</p>
                    </div>
                  </div>
                </motion.article>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
