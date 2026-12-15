"use client";

import Link from "next/link";
import { ArrowLeft, Building2, Rocket } from "lucide-react";
import { Reveal } from "./Reveal";

export function Cta() {
  return (
    <section id="cta" className="px-3 pb-8 sm:px-4" aria-labelledby="cta-heading">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-l from-primary-deep via-primary to-teal-500 px-6 py-14 text-white shadow-[var(--shadow-glow)] sm:rounded-[2.5rem] sm:px-10 sm:py-16">
        <div className="pointer-events-none absolute -start-10 top-0 h-48 w-48 rounded-full bg-accent/30 blur-3xl" />
        <div className="pointer-events-none absolute -end-8 bottom-0 h-56 w-56 rounded-full bg-white/20 blur-3xl" />

        <Reveal className="relative">
          <h2
            id="cta-heading"
            className="max-w-2xl text-3xl font-extrabold leading-snug sm:text-4xl"
          >
            همین امروز اولین مبحث را با Novis مرور کنید
          </h2>
          <p className="mt-4 max-w-xl text-base leading-8 text-white/85 sm:text-lg">
            پایه‌های اول تا دوازدهم پوشش داده شده‌اند. پلن رایگان برای شروع؛ وقتی آماده بودید، اشتراک دانش‌آموز یا دموی مدرسه را فعال کنید.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/register"
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-extrabold text-primary-deep shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl sm:w-auto"
            >
              <Rocket className="h-4 w-4" aria-hidden />
              ساخت حساب رایگان
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </Link>
            <a
              href="mailto:hello@novis.app?subject=دموی%20مدرسه"
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/35 bg-white/10 px-5 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/15 sm:w-auto"
            >
              <Building2 className="h-4 w-4" aria-hidden />
              هماهنگی دموی مدرسه
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
