import { Sparkles } from "lucide-react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-border/60 bg-surface/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-deep text-on-primary">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <p className="font-display text-xl font-bold text-foreground">Novis</p>
            <p className="mt-1 text-sm text-muted-fg">
              نوویس — یادگیری هوشمند برای پایه‌های اول تا دوازدهم
            </p>
          </div>
        </div>
        <nav
          aria-label="لینک‌های پایین صفحه"
          className="flex flex-wrap gap-x-8 gap-y-3 text-sm"
        >
          <Link
            href="/#features"
            className="cursor-pointer text-muted-fg transition-colors duration-200 hover:text-primary-strong"
          >
            قابلیت‌ها
          </Link>
          <Link
            href="/#how"
            className="cursor-pointer text-muted-fg transition-colors duration-200 hover:text-primary-strong"
          >
            مسیر شروع
          </Link>
          <Link
            href="/terms"
            className="cursor-pointer text-muted-fg transition-colors duration-200 hover:text-primary-strong"
          >
            قوانین استفاده
          </Link>
          <Link
            href="/privacy"
            className="cursor-pointer text-muted-fg transition-colors duration-200 hover:text-primary-strong"
          >
            حریم خصوصی
          </Link>
        </nav>
      </div>
      <div className="border-t border-border/60">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted-fg sm:px-6 lg:px-8">
          © {new Date().getFullYear()} Novis. تمامی حقوق محفوظ است.
        </p>
      </div>
    </footer>
  );
}
