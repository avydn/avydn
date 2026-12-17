"use client";

import { Quote } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const quotes = [
  {
    quote:
      "کسر‌ها دیگه گیج‌کننده نیستن؛ قدم‌به‌قدم با کتاب چهارم جلو رفتم.",
    name: "آیلین ر.",
    role: "دانش‌آموز پایه چهارم",
  },
  {
    quote: "هر هفته می‌بینم کجاها ضعیف‌تر است — از ابتدایی تا متوسطه. دیگر منتظر کارنامه نمی‌مانم.",
    name: "رضا ک.",
    role: "ولی دانش‌آموز",
  },
  {
    quote:
      "طرح‌درس برای همه پایه‌ها را در چند دقیقه می‌گیرم و بعد شخصی‌سازی می‌کنم. وقت کلاس برمی‌گردد به تدریس.",
    name: "مینا ش.",
    role: "معلم ریاضی",
  },
];

export function Proof() {
  return (
    <section className="mesh-light py-20 sm:py-24" aria-labelledby="proof-heading">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2
            id="proof-heading"
            className="max-w-xl text-3xl font-extrabold leading-snug text-foreground sm:text-4xl"
          >
            صدای کسانی که هر روز با درس زنده‌اند
          </h2>
        </Reveal>

        <Stagger className="mt-12 grid gap-4 md:grid-cols-3" delay={0.06}>
          {quotes.map((item) => (
            <StaggerItem key={item.name}>
              <figure className="flex h-full flex-col rounded-3xl border border-border/70 bg-surface p-6 shadow-[0_10px_36px_rgba(5,47,46,0.05)]">
                <Quote className="h-7 w-7 text-primary/50" aria-hidden />
                <blockquote className="mt-4 flex-1">
                  <p className="text-base leading-8 text-foreground">&ldquo;{item.quote}&rdquo;</p>
                </blockquote>
                <figcaption className="mt-6 border-t border-border/60 pt-4">
                  <p className="text-sm font-bold text-foreground">{item.name}</p>
                  <p className="text-sm text-muted-fg">{item.role}</p>
                </figcaption>
              </figure>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
