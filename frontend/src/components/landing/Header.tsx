"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const links = [
  { href: "/#features", label: "قابلیت‌ها" },
  { href: "/#how", label: "مسیر شروع" },
  { href: "/#roles", label: "برای چه کسانی" },
  { href: "/#cta", label: "شروع کنید" },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion();
  const { status, user } = useAuth();
  const signedIn = status === "authenticated" && user;
  const accountHref = signedIn
    ? user.profile.completed
      ? "/home"
      : "/profile"
    : "/register";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 px-2.5 pt-3 sm:px-4">
      <motion.div
        initial={reduce ? false : { y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`mx-auto flex h-14 max-w-6xl min-w-0 items-center justify-between gap-2 rounded-2xl px-2.5 transition-all duration-300 sm:h-16 sm:gap-3 sm:px-5 ${
          scrolled || open
            ? "glass shadow-[var(--shadow-lift)]"
            : "nav-idle"
        }`}
      >
        <Link href="/" className="group flex min-h-11 min-w-0 items-center gap-2 cursor-pointer sm:gap-2.5">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-deep text-on-primary shadow-[0_8px_20px_rgba(13,148,136,0.35)]">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col leading-none">
            <span className="font-display text-base font-bold tracking-tight text-foreground sm:text-xl">
              Novis
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-muted-fg">نوویس</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="ناوبری اصلی">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="cursor-pointer rounded-xl px-3.5 py-2 text-sm font-medium text-muted-fg transition-colors duration-200 hover:bg-soft/60 hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {signedIn ? (
            <Link href={accountHref} className="btn-primary text-sm">
              ورود به پنل
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold text-muted-fg transition-colors hover:text-foreground"
              >
                ورود
              </Link>
              <Link href="/register" className="btn-primary text-sm">
                شروع رایگان
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "بستن منو" : "باز کردن منو"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {open ? (
          <motion.div
            id="mobile-nav"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass mx-auto mt-2 max-w-6xl overflow-hidden rounded-2xl shadow-[var(--shadow-lift)] md:hidden"
          >
            <nav className="flex flex-col gap-1 p-3" aria-label="منوی موبایل">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="cursor-pointer rounded-xl px-3 py-3 text-base font-medium text-foreground hover:bg-soft/50"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              {signedIn ? (
                <Link
                  href={accountHref}
                  className="btn-primary mt-2 justify-center text-sm"
                  onClick={() => setOpen(false)}
                >
                  ورود به پنل
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="mt-1 rounded-xl px-3 py-3 text-base font-semibold text-foreground hover:bg-soft/50"
                    onClick={() => setOpen(false)}
                  >
                    ورود
                  </Link>
                  <Link
                    href="/register"
                    className="btn-primary mt-1 justify-center text-sm"
                    onClick={() => setOpen(false)}
                  >
                    شروع رایگان
                  </Link>
                </>
              )}
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
