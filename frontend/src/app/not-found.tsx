import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";

export const metadata: Metadata = {
  title: "پیدا نشد | Novis",
  description: "این صفحه در Novis وجود ندارد یا جابه‌جا شده است.",
};

/**
 * Root 404 UI (#43): handles both `notFound()` calls and unmatched URLs.
 * Persian copy, token-based colors so it stays readable in light/dark, and
 * always at least one way out (home) plus the exams destination.
 */
export default function NotFound() {
  return (
    <div className="mesh-light flex min-h-full flex-1 flex-col items-center justify-center px-3 py-16 text-center sm:px-4">
      <div className="w-full max-w-md rounded-[1.75rem] border border-border/80 bg-surface/90 p-6 shadow-[var(--shadow-lift)] backdrop-blur-sm sm:p-8">
        <span className="icon-tile mx-auto" aria-hidden>
          <Compass className="h-6 w-6" />
        </span>
        <p className="mt-6 font-sans text-5xl font-bold tracking-tight tabular-nums text-primary-deep" aria-hidden>
          ۴۰۴
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">
          این صفحه پیدا نشد
        </h1>
        <p className="mt-2 text-sm leading-7 text-muted-fg sm:text-base">
          آدرسی که باز کردید وجود ندارد یا جابه‌جا شده است. از یکی از مسیر‌های زیر ادامه دهید.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/home" className="btn-primary">
            بازگشت به خانه
          </Link>
          <Link href="/exams" className="btn-secondary">
            مشاهده آزمون‌ها
          </Link>
        </div>
      </div>
    </div>
  );
}
