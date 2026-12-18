"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Library,
  ListTodo,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Receipt,
  Sparkles,
  Timer,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { EmailVerifyBanner } from "@/components/auth/EmailVerifyBanner";
import { MAIN_CONTENT_ID, SkipLink } from "@/components/app/SkipLink";
import {
  drawerA11yProps,
  drawerBackgroundInert,
  drawerVisibilityClass,
} from "@/lib/a11y/drawer";
import { useFocusTrap } from "@/lib/a11y/focus-trap";
import { useAuth } from "@/contexts/auth-context";
import { useIsMobile } from "@/lib/hooks/use-media-query";
import { getUnreadCount } from "@/lib/api/messaging";
import { isStaffRole, type UserRole } from "@/lib/auth/types";

type AppShellProps = {
  children: ReactNode;
  variant?: "dashboard" | "workspace";
  /** Unread messenger count; the badge is hidden while zero. */
  messagesUnread?: number;
};

// Every real page under frontend/src/app that renders AppShell needs an entry
// here (or a pattern below); keep this map in sync with the route tree.
const titles: Record<string, string> = {
  "/home": "داشبورد",
  "/profile": "پروفایل",
  "/billing": "اشتراک",
  "/billing/result": "نتیجه پرداخت",
  "/chat": "معلم هوشمند",
  "/chat/history": "تاریخچه گفتگو",
  "/tasks": "تسک‌ها",
  "/study": "مطالعه",
  "/planner": "برنامه‌ریزی",
  "/messages": "پیام‌ها",
  "/reports": "کارنامه",
  "/exams": "آزمون‌ساز",
  "/exams/new": "ساخت آزمون",
  "/exams/analysis": "تحلیل آزمون",
  "/question-bank": "بانک سوال",
  "/question-bank/new": "سوال جدید",
  "/admin/knowledge": "دانشنامه",
  "/admin/refunds": "استرداد‌ها",
};

const HOME_TITLE = titles["/home"];

// Dynamic routes are matched by pattern, after exact entries so that static
// siblings (/chat/history, /exams/new, ...) keep their own titles.
const dynamicTitles: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/exams\/[^/]+\/take$/, "شرکت در آزمون"],
  [/^\/exams\/attempts\/[^/]+\/result$/, "نتیجه آزمون"],
  [/^\/exams\/[^/]+$/, "جزئیات آزمون"],
  [/^\/question-bank\/[^/]+$/, "ویرایش سوال"],
  [/^\/chat\/[^/]+$/, "گفتگو"],
];

type NavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  badge?: number;
};

function navItemsFor(
  role: UserRole | undefined,
  profileComplete: boolean,
  messagesUnread = 0,
): NavItem[] {
  if (!profileComplete) {
    return [{ href: "/profile", label: "پروفایل", icon: UserRound }];
  }
  if (role === "parent") {
    return [
      { href: "/home", label: "خانه", icon: LayoutDashboard },
      { href: "/tasks", label: "تسک‌ها", shortLabel: "تسک", icon: ListTodo },
      { href: "/exams", label: "آزمون‌ساز", shortLabel: "آزمون", icon: ClipboardList },
      { href: "/billing", label: "اشتراک", icon: CreditCard },
      { href: "/profile", label: "پروفایل", icon: UserRound },
    ];
  }
  if (isStaffRole(role)) {
    const staffItems: NavItem[] = [
      { href: "/home", label: "خانه", icon: LayoutDashboard },
      { href: "/exams", label: "آزمون‌ساز", shortLabel: "آزمون", icon: ClipboardList },
      { href: "/exams/analysis", label: "تحلیل آزمون", shortLabel: "تحلیل", icon: BarChart3 },
      { href: "/question-bank", label: "بانک سوال", shortLabel: "بانک", icon: Library },
    ];
    if (role === "platform_admin") {
      staffItems.push({
        href: "/admin/knowledge",
        label: "دانشنامه",
        icon: BookOpen,
      });
      staffItems.push({
        href: "/admin/refunds",
        label: "استرداد‌ها",
        icon: Receipt,
      });
    }
    staffItems.push({ href: "/profile", label: "پروفایل", icon: UserRound });
    return staffItems;
  }
  return [
    { href: "/home", label: "خانه", icon: LayoutDashboard },
    { href: "/chat", label: "معلم هوشمند", shortLabel: "معلم", icon: MessageCircle },
    { href: "/planner", label: "برنامه‌ریزی", shortLabel: "برنامه", icon: CalendarDays },
    { href: "/study", label: "مطالعه", icon: Timer },
    { href: "/exams", label: "آزمون‌ها", shortLabel: "آزمون", icon: ClipboardList },
    {
      href: "/messages",
      label: "پیام‌ها",
      icon: MessageSquare,
      badge: messagesUnread,
    },
    { href: "/reports", label: "کارنامه", icon: BarChart3 },
    { href: "/billing", label: "اشتراک", icon: CreditCard },
    { href: "/profile", label: "پروفایل", icon: UserRound },
  ];
}

function isActivePath(href: string, pathname: string) {
  if (href === "/home") return pathname === "/home";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function pageTitle(pathname: string) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (titles[path]) return titles[path];
  for (const [pattern, title] of dynamicTitles) {
    if (pattern.test(path)) return title;
  }
  // Unmapped routes fall back to the nearest parent section, then home.
  const parent = Object.keys(titles)
    .filter((key) => key !== "/home" && path.startsWith(`${key}/`))
    .sort((a, b) => b.length - a.length)[0];
  return parent ? titles[parent] : HOME_TITLE;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ن";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

function formatFaDate() {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}

export function AppShell({
  children,
  variant = "dashboard",
  messagesUnread = 0,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [collapsed, setCollapsed] = useState(variant === "workspace");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreSheetRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const isMobile = useIsMobile();
  const [polledUnread, setPolledUnread] = useState(0);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const unread = Math.max(messagesUnread, polledUnread);

  useEffect(() => {
    if (user?.role !== "student" || messagesUnread > 0) return;
    let stopped = false;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      void getUnreadCount()
        .then((count) => {
          if (!stopped) setPolledUnread(count);
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 15_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [user?.role, messagesUnread]);

  const items = useMemo(
    () =>
      navItemsFor(
        user?.role,
        Boolean(user?.profile.completed),
        unread,
      ),
    [user?.role, user?.profile.completed, unread],
  );

  const mobilePrimary = items.length > 5 ? items.slice(0, 5) : items;
  const mobileMore = items.length > 5 ? items.slice(5) : [];
  const hasMore = mobileMore.length > 0;

  useFocusTrap(moreSheetRef, {
    active: moreOpen && hasMore,
    onEscape: () => setMoreOpen(false),
  });
  // #185: below lg the sidebar is a modal drawer; at lg+ it is a static
  // sidebar, so the trap must never engage there (it would lock scroll).
  useFocusTrap(drawerRef, {
    active: isMobile && mobileOpen,
    onEscape: () => setMobileOpen(false),
    openerRef: menuButtonRef,
  });
  const activeHref = useMemo(() => {
    return items
      .filter((item) => isActivePath(item.href, pathname))
      .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  }, [items, pathname]);

  useEffect(() => {
    if (!mobileOpen && !moreOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMobileOpen(false);
      setMoreOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, moreOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => !prev);
  }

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

  const title = pageTitle(pathname);
  const homeHref = user?.profile.completed ? "/home" : "/profile";
  const roleLabel =
    user?.role === "parent"
      ? "ولی"
      : user?.role === "teacher"
        ? "معلم"
        : user?.role === "school_admin"
          ? "مدیر"
          : user?.role === "platform_admin"
            ? "مدیر پلتفرم"
            : "دانش‌آموز";
  const panelLabel =
    user?.role === "parent"
      ? "پنل اولیاء"
      : user?.role === "teacher"
        ? "پنل معلم"
        : user?.role === "school_admin"
          ? "پنل مدیر"
          : user?.role === "platform_admin"
            ? "پنل پلتفرم"
            : "پنل دانش‌آموز";

  return (
    <div className="mesh-light flex h-dvh min-h-0 w-full overflow-hidden">
      <SkipLink />
      <AnimatePresence>
        {mobileOpen ? (
          <motion.button
            type="button"
            aria-label="بستن منو"
            className="fixed inset-0 z-40 bg-night/40 backdrop-blur-[3px] lg:hidden"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              setMobileOpen(false);
              menuButtonRef.current?.focus();
            }}
          />
        ) : null}
      </AnimatePresence>

      <aside
        id="app-sidebar"
        ref={drawerRef}
        {...drawerA11yProps(isMobile, mobileOpen, {
          dialog: "منوی ناوبری",
          region: "ناوبری داشبورد",
        })}
        className={`app-sidebar fixed inset-y-0 start-0 z-50 flex h-dvh flex-col border-e border-border/70 bg-surface/95 shadow-[var(--shadow-lift)] backdrop-blur-xl transition-[transform,visibility] duration-300 ease-[var(--ease-out)] lg:static lg:z-0 lg:shadow-none ${
          collapsed ? "lg:w-[4.75rem]" : "lg:w-[16.75rem]"
        } w-[min(100%,16.75rem)] ${
          mobileOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        } ${drawerVisibilityClass(mobileOpen)}`}
      >
        <div
          className={`flex items-center gap-3 border-b border-border/60 px-3 py-4 ${
            collapsed ? "lg:justify-center lg:px-2" : ""
          }`}
        >
          <Link
            href={homeHref}
            className="flex min-w-0 items-center gap-2.5"
            title="Novis"
            onClick={() => setMobileOpen(false)}
          >
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-deep text-on-primary shadow-[0_10px_24px_rgba(13,148,136,0.35)]">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <span className={`min-w-0 leading-none ${collapsed ? "lg:sr-only" : ""}`}>
              <span className="block font-display text-lg font-bold tracking-tight">
                Novis
              </span>
              <span className="mt-1 block text-[11px] font-medium text-muted-fg">
                {panelLabel}
              </span>
            </span>
          </Link>

          <button
            type="button"
            className="ms-auto inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-muted-fg lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="بستن منو"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4" aria-label="بخش‌های اصلی">
          <ul className="space-y-1">
            {items.map((item) => {
              const active = item.href === activeHref;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={item.label}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`group relative flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition-colors duration-200 ${
                      collapsed ? "lg:justify-center lg:px-0" : ""
                    } ${
                      active
                        ? "text-primary-deep"
                        : "text-muted-fg hover:bg-soft/55 hover:text-foreground"
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={reduce ? undefined : "sidebar-active"}
                        className="absolute inset-0 rounded-2xl bg-soft/90 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-primary)_18%,transparent)]"
                        transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      />
                    ) : null}
                    <span
                      className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        active
                          ? "bg-gradient-to-br from-primary/20 to-primary/5 text-primary-deep"
                          : "text-muted-fg group-hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className={`relative z-[1] truncate ${collapsed ? "lg:sr-only" : ""}`}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border/60 p-2.5">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="mb-2 hidden min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-muted-fg transition hover:bg-soft/50 hover:text-foreground lg:flex"
            aria-label={collapsed ? "گشودن نوار کناری" : "جمع کردن نوار کناری"}
          >
            {collapsed ? (
              <ChevronsLeft className="h-4 w-4" aria-hidden />
            ) : (
              <>
                <ChevronsRight className="h-4 w-4" aria-hidden />
                <span>جمع کردن</span>
              </>
            )}
          </button>

          <div
            className={`flex items-center gap-2.5 rounded-2xl border border-border/70 bg-soft/30 p-2 ${
              collapsed ? "lg:flex-col lg:p-1.5" : ""
            }`}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-deep to-primary-strong text-xs font-extrabold text-on-primary"
              aria-hidden
            >
              {initials(user?.profile.fullName ?? "Novis")}
            </span>
            <div className={`min-w-0 flex-1 ${collapsed ? "lg:sr-only" : ""}`}>
              <p className="truncate text-sm font-bold leading-5">
                {user?.profile.fullName || "حساب کاربری"}
              </p>
              <p className="text-[11px] font-medium text-muted-fg">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl text-muted-fg transition hover:bg-surface hover:text-foreground"
              aria-label="خروج"
              title="خروج"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <EmailVerifyBanner />
        <header className="sticky top-0 z-30 flex min-h-12 shrink-0 items-center gap-3 border-b border-border/60 bg-surface/80 px-3 backdrop-blur-xl sm:px-5">
          <button
            ref={menuButtonRef}
            type="button"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-foreground lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="باز کردن منو"
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold sm:text-base">{title}</p>
            <p className="hidden truncate text-[11px] font-medium text-muted-fg sm:block">
              {formatFaDate()}
            </p>
          </div>

          <ThemeToggle />
        </header>

        {logoutError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 border-b border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger-deep sm:px-5"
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

        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          inert={drawerBackgroundInert(isMobile, mobileOpen)}
          className={
            variant === "workspace"
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              : "min-h-0 flex-1 overflow-x-clip overflow-y-auto overscroll-contain pb-[5.5rem] lg:pb-0"
          }
        >
          {children}
        </main>

        {variant === "dashboard" ? (
          <>
            <nav
              className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-surface/90 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
              aria-label="ناوبری سریع"
            >
              <ul className="mx-auto flex max-w-lg items-stretch justify-around">
                {mobilePrimary.map((item) => {
                  const active = item.href === activeHref;
                  const Icon = item.icon;
                  return (
                    <li key={`tab-${item.href}`} className="flex-1">
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-bold transition ${
                          active ? "text-primary-deep" : "text-muted-fg"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                            active ? "bg-soft text-primary-strong" : ""
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        {item.shortLabel ?? item.label}
                      </Link>
                    </li>
                  );
                })}
                {hasMore ? (
                  <li className="flex-1">
                    <button
                      type="button"
                      onClick={() => setMoreOpen(true)}
                      aria-expanded={moreOpen}
                      aria-controls="mobile-more-sheet"
                      className={`flex min-h-12 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-bold transition ${
                        moreOpen ? "text-primary-deep" : "text-muted-fg"
                      }`}
                    >
                      <span
                        className={`relative flex h-8 w-8 items-center justify-center rounded-xl ${
                          moreOpen ? "bg-soft text-primary-strong" : ""
                        }`}
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden />
                        {mobileMore.some((item) => (item.badge ?? 0) > 0) ? (
                          <span
                            className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent"
                            aria-hidden
                          />
                        ) : null}
                      </span>
                      بیشتر
                    </button>
                  </li>
                ) : null}
              </ul>
            </nav>

            <AnimatePresence>
              {moreOpen && hasMore ? (
                <>
                  <motion.button
                    type="button"
                    aria-label="بستن منوی بیشتر"
                    className="fixed inset-0 z-40 bg-night/40 backdrop-blur-[3px] lg:hidden"
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setMoreOpen(false)}
                  />
                  <motion.div
                    id="mobile-more-sheet"
                    ref={moreSheetRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="گزینه‌های بیشتر"
                    tabIndex={-1}
                    className="fixed inset-x-0 bottom-0 z-50 outline-none lg:hidden"
                    initial={reduce ? false : { y: "100%" }}
                    animate={{ y: 0 }}
                    exit={reduce ? undefined : { y: "100%" }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="mx-auto max-w-lg rounded-t-3xl border border-border/70 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lift)]">
                      <div className="mb-3 flex items-center justify-between">
                        <p className="text-sm font-extrabold">بیشتر</p>
                        <button
                          type="button"
                          onClick={() => setMoreOpen(false)}
                          className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl text-muted-fg transition hover:bg-soft/60 hover:text-foreground"
                          aria-label="بستن"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <ul className="grid max-h-[60dvh] grid-cols-2 gap-2 overflow-y-auto">
                        {mobileMore.map((item) => {
                          const Icon = item.icon;
                          return (
                            <li key={`more-${item.href}`}>
                              <Link
                                href={item.href}
                                onClick={() => setMoreOpen(false)}
                                className="flex min-h-11 items-center gap-2 rounded-2xl border border-border/70 bg-soft/20 px-3 py-2 text-sm font-bold transition hover:bg-soft/50"
                              >
                                <Icon
                                  className="h-4 w-4 shrink-0 text-primary-deep"
                                  aria-hidden
                                />
                                <span className="min-w-0 flex-1 truncate">
                                  {item.label}
                                </span>
                                {(item.badge ?? 0) > 0 ? (
                                  <span className="rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-night">
                                    {item.badge}
                                  </span>
                                ) : null}
                              </Link>
                            </li>
                          );
                        })}
                        <li>
                          <button
                            type="button"
                            onClick={() => void handleLogout()}
                            className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-2xl border border-border/70 bg-soft/20 px-3 py-2 text-sm font-bold text-muted-fg transition hover:bg-soft/50 hover:text-foreground"
                          >
                            <LogOut className="h-4 w-4 shrink-0" aria-hidden />
                            خروج
                          </button>
                        </li>
                      </ul>
                    </div>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>
          </>
        ) : null}
      </div>
    </div>
  );
}
