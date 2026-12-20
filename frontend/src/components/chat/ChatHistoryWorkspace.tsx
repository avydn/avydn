"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Download,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { SUBJECTS } from "@/lib/auth/types";
import { tehranDayKey } from "@/lib/calendar/jalali";
import {
  deleteConversation,
  exportConversation,
  listConversationsPage,
  updateConversation,
} from "@/lib/api/chat";
import { ChatError, type ConversationSummary } from "@/lib/chat/types";
import {
  CHAT_HISTORY_PAGE_SIZE,
  hasMoreHistory,
  resolveHistoryItems,
} from "@/lib/chat/history-paging";
import {
  createDebouncedSearch,
  type DebouncedSearch,
} from "@/lib/chat/search-debounce";
import {
  filterHistoryItems,
  hasHistoryClientFilter,
  historyCounterText,
  showHistoryLimitNote,
} from "@/lib/chat/history-filter";
import {
  archiveToggleLabel,
  renameToggleLabel,
} from "@/lib/chat/conversation-actions";
import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConversationRenameForm } from "./ConversationRenameForm";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ChatError ? error.message : fallback;
}

export function ChatHistoryWorkspace() {
  const router = useRouter();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [from, setFrom] = useState("");
  const [archived, setArchived] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [pendingDelete, setPendingDelete] =
    useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  // #135: the input updates immediately, but only the debounced value triggers
  // a request. Reuses the sidebar helper (#112) so the timer survives renders.
  const searchDebounceRef = useRef<DebouncedSearch | null>(null);
  useEffect(() => {
    searchDebounceRef.current ??= createDebouncedSearch((next: string) =>
      setQuery(next),
    );
    const searchDebounce = searchDebounceRef.current;
    searchDebounce.schedule(search.trim());
    return () => searchDebounce.cancel();
  }, [search]);

  // Latest request wins: a response from a superseded query/filter/page is
  // dropped instead of overwriting the newer list.
  const requestSeqRef = useRef(0);

  const loadFirstPage = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    const result = await listConversationsPage({
      q: query,
      page: 1,
      pageSize: CHAT_HISTORY_PAGE_SIZE,
      archived,
    });
    if (seq !== requestSeqRef.current) return;
    setItems(result.items);
    setTotal(result.total);
    setPage(result.page);
    setHasMore(hasMoreHistory(result));
  }, [query, archived]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setLoadingMore(false);
      setError(null);
      try {
        await loadFirstPage();
      } catch (err: unknown) {
        if (active) {
          setError(
            messageOf(err, "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید."),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      // Drop an in-flight response on unmount/filter change as well.
      requestSeqRef.current += 1;
    };
  }, [loadFirstPage]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const seq = ++requestSeqRef.current;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await listConversationsPage({
        q: query,
        page: page + 1,
        pageSize: CHAT_HISTORY_PAGE_SIZE,
        archived,
      });
      if (seq !== requestSeqRef.current) return;
      setItems((current) =>
        resolveHistoryItems(current, result.items, "append"),
      );
      setTotal(result.total);
      setPage(result.page);
      setHasMore(hasMoreHistory(result));
    } catch (err) {
      if (seq === requestSeqRef.current) {
        setError(messageOf(err, "بارگذاری بیشتر ناموفق بود. دوباره تلاش کنید."));
      }
    } finally {
      if (seq === requestSeqRef.current) setLoadingMore(false);
    }
  }

  async function refresh() {
    setLoadingMore(false);
    setError(null);
    await loadFirstPage();
  }

  function retryLoad() {
    setError(null);
    setLoading(true);
    setLoadingMore(false);
    void loadFirstPage()
      .catch((err: unknown) =>
        setError(messageOf(err, "بارگذاری تاریخچه ناموفق بود.")),
      )
      .finally(() => setLoading(false));
  }

  const clientFilter = { subject, from };
  const hasClientFilters = hasHistoryClientFilter(clientFilter);
  const visible = filterHistoryItems(items, clientFilter);
  const counter = historyCounterText({
    visible: visible.length,
    loaded: items.length,
    total,
    hasMore,
    clientFiltered: hasClientFilters,
  });

  function startRename(item: ConversationSummary) {
    setRenaming(item.id);
    setDraftTitle(item.title);
  }

  function cancelRename() {
    setRenaming(null);
    setDraftTitle("");
  }

  async function rename(item: ConversationSummary) {
    try {
      await updateConversation(item.id, { title: draftTitle });
      setRenaming(null);
      await refresh();
    } catch (err) {
      setError(messageOf(err, "تغییر نام ناموفق بود. دوباره تلاش کنید."));
    }
  }

  async function archive(item: ConversationSummary) {
    try {
      await updateConversation(item.id, { archived: !archived });
      await refresh();
    } catch (err) {
      setError(messageOf(err, "بایگانی ناموفق بود. دوباره تلاش کنید."));
    }
  }

  function requestRemove(item: ConversationSummary) {
    setPendingDelete(item);
  }

  async function confirmRemove() {
    if (!pendingDelete || deleting) return;
    const item = pendingDelete;
    setDeleting(true);
    try {
      await deleteConversation(item.id);
      setPendingDelete(null);
      await refresh();
    } catch (err) {
      setError(messageOf(err, "حذف گفتگو ناموفق بود. دوباره تلاش کنید."));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  // The Shamsi field needs a complete day key, but an empty `from` means "no
  // date filter": show today until the user actually picks a date.
  const todayKey = tehranDayKey();

  return (
    <DashboardPage>
      <PageHero
        kicker="معلم هوشمند"
        title="تاریخچه گفتگو‌ها"
        description="گفتگو‌های خود را جستجو، ویرایش و بایگانی کنید."
        action={
          <Link href="/chat" className="btn-secondary btn-compact">
            گفتگوی جدید
          </Link>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={retryLoad} className="mt-4" />
      ) : null}

      <DashboardPanel className="mt-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-bold">
            جستجو
            <span className="mt-1 flex items-center gap-2 rounded-xl border border-border px-3">
              <Search className="h-4 w-4 text-muted-fg" aria-hidden />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                maxLength={100}
                placeholder="عنوان یا متن گفتگو"
                className="min-h-11 w-full bg-transparent text-sm font-normal outline-none"
              />
            </span>
          </label>
          <label className="text-xs font-bold">
            درس
            <select
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              className="field-control mt-1"
            >
              <option value="">همه درس‌ها</option>
              {SUBJECTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="text-xs font-bold">
            <ShamsiDateField
              label="از تاریخ"
              value={from || todayKey}
              onChange={setFrom}
              hint={
                from
                  ? "تقویم هجری شمسی"
                  : "تا انتخاب تاریخ، فیلتری اعمال نمی‌شود."
              }
            />
            {from ? (
              <button
                type="button"
                onClick={() => setFrom("")}
                className="mt-1 text-[11px] font-normal text-muted-fg underline"
              >
                پاک کردن تاریخ
              </button>
            ) : null}
          </div>
          <label className="flex min-h-11 items-center gap-2 self-end text-xs font-bold">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            نمایش بایگانی شده‌ها
          </label>
        </div>

        <p className="mt-3 text-xs text-muted-fg">{counter}</p>
        {showHistoryLimitNote(hasClientFilters, hasMore) ? (
          <p className="mt-1 text-[11px] text-muted-fg">
            فیلتر درس و تاریخ فقط روی گفتگوهای بارگذاری‌شده اعمال می‌شود.
          </p>
        ) : null}

        {loading ? (
          <div className="mt-3 space-y-2" role="status">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-14 animate-pulse rounded-xl bg-soft/40" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="mt-3 text-sm text-muted-fg">
            {items.length === 0
              ? "گفتگویی مطابق فیلتر‌ها پیدا نشد."
              : "در گفتگوهای بارگذاری‌شده موردی مطابق فیلتر‌ها پیدا نشد."}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60">
            {visible.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-3">
                {renaming === item.id ? (
                  <ConversationRenameForm
                    label="عنوان جدید"
                    value={draftTitle}
                    onChange={setDraftTitle}
                    onSave={() => void rename(item)}
                    onCancel={cancelRename}
                    className="min-w-0 flex-1"
                    inputClassName="field-control w-full"
                    actionsClassName="mt-1 flex flex-wrap gap-2"
                    saveClassName="btn-primary btn-compact text-xs"
                    cancelClassName="btn-secondary btn-compact text-xs"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => router.push(`/chat/${item.id}`)}
                    className="min-w-0 flex-1 text-start"
                  >
                    <p className="truncate text-sm font-extrabold">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-fg">
                      {item.preview}
                    </p>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (renaming === item.id) void rename(item);
                    else startRename(item);
                  }}
                  aria-label={renameToggleLabel(
                    renaming === item.id,
                    item.title,
                  )}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-soft"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void archive(item)}
                  aria-label={archiveToggleLabel(archived, item.title)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-soft"
                >
                  {archived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Archive className="h-3.5 w-3.5" aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    void exportConversation(item.id).catch((err: unknown) => {
                      setError(
                        messageOf(
                          err,
                          "دریافت گفتگو ناموفق بود. دوباره تلاش کنید.",
                        ),
                      );
                    });
                  }}
                  aria-label={`دریافت متن ${item.title}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-soft"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => requestRemove(item)}
                  aria-label={`حذف ${item.title}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-danger hover:bg-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        {hasMore && !loading ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="btn-secondary btn-compact mt-3 w-full disabled:opacity-60"
          >
            {loadingMore ? "در حال بارگذاری…" : "بیشتر"}
          </button>
        ) : null}
      </DashboardPanel>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="حذف گفتگو"
        description={
          pendingDelete
            ? `گفتگو «${pendingDelete.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف گفتگو"
        busy={deleting}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setPendingDelete(null)}
      />
    </DashboardPage>
  );
}
