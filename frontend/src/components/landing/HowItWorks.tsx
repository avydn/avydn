"use client";

import { Camera, Compass, Route } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const steps = [
  {
    n: "۱",
    title: "پایه و درس را مشخص کنید",
    body: "پایه‌های اول تا دوازدهم — از ابتدایی تا متوسطه دوم، با کتب رسمی وزارت آموزش و پرورش.",
    icon: Compass,
  },
  {
    n: "۲",
    title: "سوال بپرسید یا عکس بفرستید",
    body: "متنی بنویسید یا تصویر تکلیف را آپلود کنید؛ سیستم مبحث را تشخیص می‌دهد و گفتگو را باز می‌کند.",
    icon: Camera,
  },
  {
    n: "۳",
    title: "قدم‌به‌قدم یاد بگیرید",
    body: "به جای جواب آماده، راهنمایی مرحله‌ای می‌گیرید؛ تاریخچه مکالمه برای مرور دوباره ذخیره می‌شود.",
    icon: Route,
  },
];

export function HowItWorks() {
  return (
    <section
      id="how"
      className="relative overflow-hidden py-20 sm:py-24"
      aria-labelledby="how-heading"
    >
      <div className="pointer-events-none absolute inset-0 bg-night" />
      <div className="pointer-events-none absolute inset-0 mesh-night opacity-90" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2
            id="how-heading"
            className="max-w-xl text-3xl font-extrabold leading-snug text-white sm:text-4xl"
          >
            سه قدم تا اولین جلسه با معلم هوشمند
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-8 text-white/65 sm:text-lg">
            بدون نصب پیچیده؛ روی موبایل و وب کار می‌کند.
          </p>
        </Reveal>

        <Stagger className="mt-12 grid gap-5 lg:grid-cols-3" delay={0.1}>
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <StaggerItem key={step.n}>
                <article className="glass-dark relative h-full rounded-3xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/25 text-teal-100">
                      <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                    </span>
                    <span
                      className="font-sans text-4xl font-extrabold tabular-nums text-white/15"
                      aria-hidden
                    >
                      {step.n}
                    </span>
                  </div>
                  <h3 className="mt-6 text-lg font-bold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-white/65">{step.body}</p>
                </article>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
