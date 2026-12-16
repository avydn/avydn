"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { useAuth } from "@/contexts/auth-context";

export function AppHeader() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const chatActive = pathname.startsWith("/chat");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLogoutError(null);
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch {
      // #42: the session was not revoked, so stay on the page and say why.
      setLogoutError("خروج از حساب ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-border/70 bg-surface/80 px-3 py-3 backdrop-blur-md sm:px-4">
      <div className="mx-auto flex max-w-5xl min-w-0 items-center justify-between gap-2 sm:gap-3">
        <Link href="/home" className="inline-flex min-w-0 items-center gap-2 sm:gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-deep text-on-primary">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <span className="font-display truncate text-base font-bold sm:text-lg">Novis</span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {user?.role === "student" ? (
            <Link
              href="/chat"
              aria-label="معلم هوشمند"
              className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border px-2.5 text-sm font-semibold transition sm:min-w-0 sm:px-3 ${
                chatActive
                  ? "border-primary/40 bg-soft/70 text-primary-deep"
                  : "border-border bg-surface text-foreground hover:border-primary/40"
              }`}
            >
              <MessageCircle className="h-4 w-4 text-primary-deep" aria-hidden />
              <span className="hidden sm:inline">معلم هوشمند</span>
            </Link>
          ) : null}
          <Link
            href="/profile"
            aria-label={user?.profile.fullName || "پروفایل"}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-2.5 text-sm font-semibold text-foreground transition hover:border-primary/40 sm:min-w-0 sm:px-3"
          >
            <UserRound className="h-4 w-4 text-primary-deep" aria-hidden />
            <span className="hidden sm:inline">{user?.profile.fullName ?? "پروفایل"}</span>
          </Link>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-muted-fg transition hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="خروج"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
      {logoutError ? (
        <div
          role="alert"
          className="mx-auto mt-2 flex max-w-5xl flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300"
        >
          <span className="min-w-0 flex-1">{logoutError}</span>
          <button
            type="button"
            className="btn-secondary btn-compact"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
          >
            {loggingOut ? "در حال خروج…" : "تلاش دوباره"}
          </button>
        </div>
      ) : null}
    </header>
  );
}
