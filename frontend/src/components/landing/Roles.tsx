"use client";

import { motion } from "framer-motion";
import {
  GraduationCap,
  School,
  Users,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const roles: {
  title: string;
  body: string;
  icon: LucideIcon;
  tone: "primary" | "accent";
}[] = [
  {
    title: "دانش‌آموز",
    body: "راهنمایی مرحله‌ای روی مباحث کتاب درسی پایه‌های اول تا دوازدهم، آمادگی آزمون، و مرور نقاط ضعف.",
    icon: GraduationCap,
    tone: "primary",
  },
  {
    title: "ولی",
    body: "داشبورد پیشرفت فرزند از ابتدایی تا متوسطه، گزارش هفتگی، و اعلان وقتی توجه ویژه لازم است.",
    icon: Users,
    tone: "accent",
  },
  {
    title: "معلم",
    body: "طرح‌درس و آزمون‌ساز هوشمند برای همه پایه‌ها، منطبق با اهداف برنامه درسی وزارت.",
    icon: UserRound,
    tone: "primary",
  },
  {
    title: "مدیر مدرسه",
    body: "نمای یکپارچه از عملکرد آموزشی همه پایه‌ها، ارتباط با اولیاء، و گزارش‌های مدیریتی.",
    icon: School,
    tone: "accent",
  },
];

export function Roles() {
  return (
    <section id="roles" className="mesh-light relative py-20 sm:py-24" aria-labelledby="roles-heading">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2
            id="roles-heading"
            className="max-w-xl text-3xl font-extrabold leading-snug text-foreground sm:text-4xl"
          >
            یک پلتفرم، چهار تجربه اختصاصی
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-8 text-muted-fg sm:text-lg">
            هر نقش همان چیزی را می‌بیند که واقعاً به آن نیاز دارد — با آیکون‌ها و مسیر‌های واضح.
          </p>
        </Reveal>

        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" delay={0.05}>
          {roles.map((role) => {
            const Icon = role.icon;
            return (
              <StaggerItem key={role.title}>
                <motion.article
                  whileHover={{ y: -6 }}
                  transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  className="group h-full cursor-default rounded-3xl border border-border/70 bg-surface/90 p-5 shadow-[0_10px_40px_rgba(5,47,46,0.06)] transition-shadow duration-300 hover:shadow-[var(--shadow-lift)]"
                >
                  <span
                    className={`icon-tile ${role.tone === "accent" ? "icon-tile-accent" : ""} transition-transform duration-300 group-hover:scale-110`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                  </span>
                  <h3 className="mt-5 text-lg font-bold text-foreground">{role.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted-fg">{role.body}</p>
                </motion.article>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
