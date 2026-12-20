"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { Archive, History, MessageSquarePlus, Pencil, Search, Trash2, X } from "lucide-react";
import { drawerA11yProps, drawerVisibilityClass } from "@/lib/a11y/drawer";
import { useFocusTrap } from "@/lib/a11y/focus-trap";
import { toFaDigits } from "@/lib/calendar/jalali";
import { useIsMobile } from "@/lib/hooks/use-media-query";
import { SUBJECTS } from "@/lib/auth/types";
import type { ConversationSummary, DailyUsage } from "@/lib/chat/types";
import { needsRenewalCta } from "@/lib/chat/types";
import {
  createSearchDispatcher,
  type SearchDispatcher,
} from "@/lib/chat/search-debounce";
import { ChatHistoryError } from "./ChatHistoryError";
import { ConversationRenameForm } from "./ConversationRenameForm";

type ChatSidebarProps = {
  items: ConversationSummary[];
  activeId: string | null;
  usage: DailyUsage | null;
  open: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename?: (id: string, title: string) => void;
  onArchive?: (id: string) => void;
  onSearch?: (query: string) => void;
  /** Last failed list search (#183): shows a manual retry instead of
   * letting the debounce re-trigger the request loop. */
  searchError?: string | null;
  onRetrySearch?: () => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  /** A "بیشتر" request is in flight: the button is disabled (#183). */
  loadingMore?: boolean;
};

function formatRelative(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "همین الان";
  if (minutes < 60) return `${toFaDigits(minutes)} دقیقه پیش`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${toFaDigits(hours)} ساعت پیش`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${toFaDigits(days)} روز پیش`;
  return new Intl.DateTimeFormat("fa-IR", {
    month: "short",
    day: "numeric",
  }).format(new Date(iso));
}

type ConversationMenuProps = {
  /** The ⋯ button that opened the menu; focus returns here on close. */
  openerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onRename?: () => void;
  onArchive?: () => void;
};

/**
 * Per-conversation "⋯" popover (#39): trapped focus, Escape/outside-click
 * close, and focus return to the trigger. Rendered only while open so the
 * trap hooks mount/unmount with it.
 */
function ConversationMenu({
  openerRef,
  onClose,
  onRename,
  onArchive,
}: ConversationMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  useFocusTrap(menuRef, {
    onEscape: onClose,
    openerRef,
    lockScroll: false,
  });

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (openerRef.current?.contains(target)) return;
      onClose();
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onClose, openerRef]);

  return (
    <div
      ref={menuRef}
      tabIndex={-1}
      className="absolute z-10 mt-10 flex w-40 flex-col gap-2 rounded-xl border border-border bg-surface p-1 shadow-lg outline-none"
    >
      {onRename ? (
        <button
          type="button"
          onClick={onRename}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-xs font-bold"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden /> تغییر نام
        </button>
      ) : null}
      {onArchive ? (
        <button
          type="button"
          onClick={onArchive}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-xs font-bold"
        >
          <Archive className="h-3.5 w-3.5" aria-hidden /> بایگانی
        </button>
      ) : null}
    </div>
  );
}

export function ChatSidebar({
  items,
  activeId,
  usage,
  open,
  onClose,
  onSelect,
  onNew,
  onDelete,
  onRename,
  onArchive,
  onSearch,
  searchError,
  onRetrySearch,
  onLoadMore,
  hasMore,
  loadingMore,
}: ChatSidebarProps) {
  const asideRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const isMobile = useIsMobile();

  // The sidebar is a slide-over drawer on mobile (`open`); on desktop it is
  // static, so the trap only engages while it is actually a layered surface.
  useFocusTrap(asideRef, { active: isMobile && open, onEscape: onClose });

  // #112/#183: the debounce must depend on the typed query only. The parent
  // may pass a fresh callback identity every render; keeping it in a ref
  // stops that from rescheduling the timer, which used to loop
  // GET /conversations every ~300ms until the API answered 429.
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);

  // The dispatcher owns the last-sent gate (#183): it survives effect
  // re-runs, so a fresh onSearch identity and the initial empty mount cannot
  // re-issue the query the workspace already has.
  const searchDispatcherRef = useRef<SearchDispatcher | null>(null);
  useEffect(() => {
    searchDispatcherRef.current ??= createSearchDispatcher((query: string) => {
      onSearchRef.current?.(query);
    });
    const dispatcher = searchDispatcherRef.current;
    dispatcher.push(search);
    return () => dispatcher.cancel();
  }, [search]);

  function startRename(id: string, title: string) {
    setRenamingId(id);
    setDraftTitle(title);
    setMenuId(null);
  }

  function cancelRename() {
    setRenamingId(null);
    setDraftTitle("");
  }

  function saveRename(id: string) {
    onRename?.(id, draftTitle);
    setRenamingId(null);
  }

  return (
    <>
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-night/30 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-label="بستن"
        />
      ) : null}

      <aside
        ref={asideRef}
        tabIndex={-1}
        {...drawerA11yProps(isMobile, open, {
          dialog: "تاریخچه گفتگو‌ها",
          region: "تاریخچه گفتگو‌ها",
        })}
        className={`fixed inset-y-0 start-0 z-40 flex w-[min(100%,20rem)] flex-col border-e border-border/80 bg-surface/95 shadow-[var(--shadow-lift)] outline-none transition-[transform,visibility] duration-300 ease-[var(--ease-out)] lg:static lg:z-0 lg:order-first lg:w-80 lg:translate-x-0 lg:shadow-none ${
          open ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        } ${drawerVisibilityClass(open)}`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-primary-deep">تاریخچه</p>
            <h2 className="text-base font-extrabold">گفتگو‌های شما</h2>
          </div>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface lg:hidden"
            onClick={onClose}
            aria-label="بستن تاریخچه"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-border/70 px-4 py-3">
          {onSearch ? (
            <label className="mb-2 block">
              <span className="sr-only">جستجوی گفتگو‌ها</span>
              <span className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3">
                <Search className="h-4 w-4 text-muted-fg" aria-hidden />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={100}
                  placeholder="جستجو در گفتگو‌ها…"
                  className="min-h-11 w-full bg-transparent text-sm outline-none"
                />
              </span>
            </label>
          ) : null}
          {searchError ? (
            <ChatHistoryError
              message={searchError}
              onRetry={onRetrySearch}
              className="mb-2"
            />
          ) : null}
          <button type="button" className="btn-primary w-full text-sm" onClick={onNew}>
            <MessageSquarePlus className="h-4 w-4" aria-hidden />
            گفتگوی جدید
          </button>
          {usage ? (
            <p className="mt-2 text-center text-xs text-muted-fg">
              امروز {toFaDigits(usage.used)} از {toFaDigits(usage.limit)} سوال
              {needsRenewalCta(usage) ? (
                <>
                  {" · "}
                  <Link href="/billing?from=chat" className="font-semibold text-primary-deep hover:underline">
                    {usage.status === "expired" || usage.expiringSoon
                      ? "تمدید"
                      : "ارتقا"}
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-soft/30 px-4 py-6 text-center text-sm text-muted-fg">
              هنوز گفتگویی ندارید. اولین سوال درسی‌تان را بپرسید.
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((item) => {
                const subject = SUBJECTS.find((s) => s.id === item.subject)?.label;
                const active = item.id === activeId;
                return (
                  <li key={item.id} className="relative">
                    <div
                      className={`group flex items-stretch gap-2 rounded-2xl transition ${
                        active ? "bg-soft/80" : "hover:bg-soft/40"
                      }`}
                    >
                      {renamingId === item.id && onRename ? (
                        <ConversationRenameForm
                          label="عنوان جدید گفتگو"
                          value={draftTitle}
                          onChange={setDraftTitle}
                          onSave={() => saveRename(item.id)}
                          onCancel={cancelRename}
                          className="min-w-0 flex-1 px-3 py-2.5"
                          inputClassName="min-h-11 w-full rounded-lg border border-border bg-surface px-2 text-sm"
                          actionsClassName="mt-1 flex flex-wrap gap-1"
                          saveClassName="min-h-11 rounded-lg bg-primary-strong px-3 text-xs font-bold text-on-primary"
                          cancelClassName="min-h-11 rounded-lg border border-border px-3 text-xs font-bold"
                        />
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onSelect(item.id)}
                            className="min-w-0 flex-1 px-3 py-2.5 text-start"
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-bold">
                                {item.title}
                              </span>
                              <span className="shrink-0 text-[11px] text-muted-fg">
                                {formatRelative(item.updatedAt)}
                              </span>
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-fg">
                              {subject}
                              {item.preview ? ` · ${item.preview}` : ""}
                            </span>
                          </button>
                          {onRename || onArchive ? (
                            <button
                              type="button"
                              className="my-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-muted-fg hover:bg-soft"
                              aria-label={`گزینه‌ها ${item.title}`}
                              aria-expanded={menuId === item.id}
                              onClick={(event) => {
                                menuTriggerRef.current = event.currentTarget;
                                setMenuId(menuId === item.id ? null : item.id);
                              }}
                            >
                              <span aria-hidden>⋯</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="me-1 my-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-muted-fg transition hover:bg-soft hover:text-foreground"
                            aria-label={`حذف ${item.title}`}
                            onClick={() => onDelete(item.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      {menuId === item.id ? (
                        <ConversationMenu
                          openerRef={menuTriggerRef}
                          onClose={() => setMenuId(null)}
                          onRename={
                            onRename
                              ? () => startRename(item.id, item.title)
                              : undefined
                          }
                          onArchive={
                            onArchive
                              ? () => {
                                  onArchive(item.id);
                                  setMenuId(null);
                                }
                              : undefined
                          }
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {hasMore && onLoadMore ? (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="mt-2 min-h-11 w-full rounded-xl border border-border text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingMore ? "در حال بارگذاری…" : "بیشتر"}
            </button>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-border/70 px-4 py-3 text-xs text-muted-fg">
          <Link
            href="/chat/history"
            className="inline-flex items-center gap-1 font-semibold text-primary-deep hover:underline"
          >
            <History className="h-3.5 w-3.5" aria-hidden /> تاریخچه کامل
          </Link>
          <Link href="/home" className="hover:underline">
            بازگشت به خانه
          </Link>
        </div>
      </aside>
    </>
  );
}
