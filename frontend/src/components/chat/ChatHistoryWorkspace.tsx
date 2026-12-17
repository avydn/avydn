"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Download, Pencil, Search, Trash2 } from "lucide-react";
import { SUBJECTS } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  deleteConversation,
  exportConversation,
  listConversationsPage,
  updateConversation,
} from "@/lib/api/chat";
import { ChatError, type ConversationSummary } from "@/lib/chat/types";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ChatError ? error.message : fallback;
}

export function ChatHistoryWorkspace() {
  const router = useRouter();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [from, setFrom] = useState("");
  const [archived, setArchived] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [pendingDelete, setPendingDelete] =
    useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    const result = await listConversationsPage({
      q: query,
      page: 1,
      pageSize: 50,
      archived,
    });
    setItems(result.items);
    setTotal(result.total);
  }, [query, archived]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve()
      .then(() => load())
      .catch((err: unknown) => {
        if (!cancelled) setError(messageOf(err, "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  function retryLoad() {
    setError(null);
    setLoading(true);
    void load()
      .catch((err: unknown) => setError(messageOf(err, "بارگذاری تاریخچه ناموفق بود.")))
      .finally(() => setLoading(false));
  }

  const visible = items.filter((item) => {
    if (subject && item.subject !== subject) return false;
    if (from && item.updatedAt.slice(0, 10) < from) return false;
    return true;
  });

  async function rename(item: ConversationSummary) {
    try {
      await updateConversation(item.id, { title: draftTitle });
      setRenaming(null);
      await load();
    } catch (err) {
      setError(messageOf(err, "تغییر نام ناموفق بود. دوباره تلاش کنید."));
    }
  }

  async function archive(item: ConversationSummary) {
    try {
      await updateConversation(item.id, { archived: !archived });
      await load();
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
      await load();
    } catch (err) {
      setError(messageOf(err, "حذف گفتگو ناموفق بود. دوباره تلاش کنید."));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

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
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={100}
                placeholder="عنوان یا متن گفتگو"
                className="min-h-10 w-full bg-transparent text-sm font-normal outline-none"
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
          <label className="text-xs font-bold">
            از تاریخ
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="field-control mt-1"
            />
          </label>
          <label className="flex items-center gap-2 self-end text-xs font-bold">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            نمایش بایگانی شده‌ها
          </label>
        </div>

        <p className="mt-3 text-xs text-muted-fg">{toFaDigits(total)} گفتگو یافت شد</p>

        {loading ? (
          <div className="mt-3 space-y-2" role="status">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-14 animate-pulse rounded-xl bg-soft/40" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="mt-3 text-sm text-muted-fg">گفتگویی مطابق فیلتر‌ها پیدا نشد.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60">
            {visible.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-3">
                <button
                  type="button"
                  onClick={() => router.push(`/chat/${item.id}`)}
                  className="min-w-0 flex-1 text-start"
                >
                  <p className="truncate text-sm font-extrabold">
                    {renaming === item.id ? draftTitle : item.title}
                  </p>
                  <p className="truncate text-xs text-muted-fg">{item.preview}</p>
                </button>
                {renaming === item.id ? (
                  <input
                    value={draftTitle}
                    onChange={(event) => setDraftTitle(event.target.value)}
                    maxLength={120}
                    aria-label="عنوان جدید"
                    className="field-control w-40"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    if (renaming === item.id) void rename(item);
                    else {
                      setRenaming(item.id);
                      setDraftTitle(item.title);
                    }
                  }}
                  aria-label={`تغییر نام ${item.title}`}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-soft"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void archive(item)}
                  aria-label={`بایگانی ${item.title}`}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-soft"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden />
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
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-soft"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => requestRemove(item)}
                  aria-label={`حذف ${item.title}`}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl text-danger hover:bg-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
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
