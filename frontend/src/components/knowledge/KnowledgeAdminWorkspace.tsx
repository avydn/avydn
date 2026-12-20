"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, FileText, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import {
  GRADES,
  SUBJECTS,
  getSubjectLabel,
  type SubjectId,
} from "@/lib/curriculum";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  createTextDocument,
  deleteKnowledgeDocument,
  getKnowledgeDocument,
  listKnowledgeDocuments,
  reindexKnowledgeDocument,
  searchKnowledge,
  uploadKnowledgeFile,
} from "@/lib/api/knowledge";
import {
  buildFileUploadMeta,
  buildSearchInput,
  buildTextDocumentInput,
} from "@/lib/knowledge/request-params";
import {
  KnowledgeError,
  type KnowledgeDocument,
  type KnowledgeList,
  type KnowledgeSearchResult,
  type KnowledgeStatus,
} from "@/lib/knowledge/types";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
  PanelHeader,
} from "@/components/dashboard/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";

const STATUS_LABEL: Record<KnowledgeStatus, string> = {
  pending: "در انتظار",
  processing: "در حال پردازش",
  ready: "آماده",
  failed: "ناموفق",
};

function messageOf(error: unknown, fallback: string): string {
  return error instanceof KnowledgeError ? error.message : fallback;
}

export function KnowledgeAdminWorkspace() {
  const { user } = useAuth();
  const [list, setList] = useState<KnowledgeList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [statusFilter, setStatusFilter] = useState<KnowledgeStatus | "">("");
  const [tab, setTab] = useState<"text" | "file">("text");
  const [title, setTitle] = useState("");
  const [docSubject, setDocSubject] = useState<string>(SUBJECTS[0]?.id ?? "math");
  const [docGrade, setDocGrade] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDeleteDocument, setPendingDeleteDocument] =
    useState<KnowledgeDocument | null>(null);
  const [deletingDocument, setDeletingDocument] = useState(false);
  const [query, setQuery] = useState("");
  const [searchSubject, setSearchSubject] = useState("");
  const [searchGrade, setSearchGrade] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<KnowledgeSearchResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const hasSearchFilter = searchSubject !== "" || searchGrade !== "";

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const next = await listKnowledgeDocuments({
      subject: subject || undefined,
      status: statusFilter || undefined,
      pageSize: 50,
    });
    setList(next);
    return next;
  }, [subject, statusFilter]);

  useEffect(() => {
    if (user?.role !== "platform_admin") return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => {
        if (!cancelled) setError(messageOf(err, "بارگذاری دانشنامه ناموفق بود. دوباره تلاش کنید."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reload]);

  // Poll while any document is still being processed.
  useEffect(() => {
    if (!list?.items.some((item) => item.status === "pending" || item.status === "processing")) {
      return;
    }
    let stopped = false;
    const timer = setInterval(() => {
      if (stopped) return;
      void reload(true).catch(() => undefined);
    }, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [list, reload]);

  async function refreshOne(document: KnowledgeDocument) {
    try {
      const next = await getKnowledgeDocument(document.id);
      setList((current) =>
        current
          ? {
              ...current,
              items: current.items.map((item) =>
                item.id === next.id ? next : item,
              ),
            }
          : current,
      );
    } catch {
      // The next poll will retry.
    }
  }

  async function submitDocument(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (tab === "text") {
        await createTextDocument(
          buildTextDocumentInput({
            title,
            subject: docSubject,
            grade: docGrade,
            content,
          }),
        );
      } else {
        if (!file) throw new KnowledgeError("VALIDATION", "فایلی انتخاب کنید.");
        await uploadKnowledgeFile(
          file,
          buildFileUploadMeta({
            title,
            subject: docSubject,
            grade: docGrade,
          }),
        );
      }
      setNotice("سند ثبت شد. پس از پردازش، وضعیت آن «آماده» می‌شود.");
      setTitle("");
      setContent("");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await reload(true);
    } catch (err) {
      setFormError(messageOf(err, "ثبت سند ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setBusy(false);
    }
  }

  async function reindex(document: KnowledgeDocument) {
    try {
      await reindexKnowledgeDocument(document.id);
      setNotice("بازسازی سند آغاز شد.");
      await reload(true);
    } catch (err) {
      setError(messageOf(err, "بازسازی سند ناموفق بود. دوباره تلاش کنید."));
    }
  }

  function requestRemove(document: KnowledgeDocument) {
    setPendingDeleteDocument(document);
  }

  async function confirmRemove() {
    if (!pendingDeleteDocument || deletingDocument) return;
    const document = pendingDeleteDocument;
    setDeletingDocument(true);
    try {
      await deleteKnowledgeDocument(document.id);
      setPendingDeleteDocument(null);
      setNotice("سند حذف شد.");
      await reload(true);
    } catch (err) {
      setError(messageOf(err, "حذف سند ناموفق بود. دوباره تلاش کنید."));
      setPendingDeleteDocument(null);
    } finally {
      setDeletingDocument(false);
    }
  }

  async function performSearch(filters: { subject: string; grade: string }) {
    setFormError(null);
    setSearching(true);
    try {
      setResult(
        await searchKnowledge(
          buildSearchInput({
            query,
            subject: filters.subject,
            grade: filters.grade,
          }),
        ),
      );
    } catch (err) {
      setFormError(messageOf(err, "جستجو ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setSearching(false);
    }
  }

  function runSearch(event: React.FormEvent) {
    event.preventDefault();
    void performSearch({ subject: searchSubject, grade: searchGrade });
  }

  function clearSearchFilters() {
    setSearchSubject("");
    setSearchGrade("");
    if (query.trim().length >= 2) {
      void performSearch({ subject: "", grade: "" });
    } else {
      setResult(null);
    }
  }

  function retryLoad() {
    setError(null);
    void reload()
      .catch((err: unknown) => setError(messageOf(err, "بارگذاری دانشنامه ناموفق بود.")))
      .finally(() => setLoading(false));
  }

  if (user && user.role !== "platform_admin") {
    return (
      <DashboardPage>
        <DashboardPanel>
          <p className="text-sm text-muted-fg">
            دانشنامه فقط برای مدیر پلتفرم در دسترس است.
          </p>
        </DashboardPanel>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="مدیریت محتوا"
        title="دانشنامه"
        description="متن و فایل درسی را اضافه کنید تا معلم هوشمند هنگام پاسخ به آن استناد کند."
      />

      {error ? (
        <ErrorState message={error} onRetry={retryLoad} className="mt-4" />
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 text-sm text-primary-deep">
          {notice}
        </p>
      ) : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <DashboardPanel>
          <PanelHeader title="افزودن سند" icon={Upload} />
          <div className="mb-3 flex gap-2" role="tablist" aria-label="روش افزودن">
            {(["text", "file"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={`min-h-11 rounded-xl px-3 text-sm font-bold ${
                  tab === value ? "bg-primary-strong text-on-primary" : "bg-soft/50"
                }`}
              >
                {value === "text" ? "پست متن" : "آپلود فایل"}
              </button>
            ))}
          </div>
          <form onSubmit={submitDocument} className="flex flex-col gap-3">
            <label className="text-xs font-bold">
              عنوان
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold">
                درس
                <select
                  value={docSubject}
                  onChange={(event) => setDocSubject(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
                >
                  {SUBJECTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold">
                پایه (اختیاری)
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={docGrade}
                  onChange={(event) => setDocGrade(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>
            {tab === "text" ? (
              <label className="text-xs font-bold">
                متن سند
                <textarea
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  rows={7}
                  required
                  maxLength={500_000}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
                />
              </label>
            ) : (
              <label className="text-xs font-bold">
                فایل PDF یا متنی (حداکثر ۲۰ مگابایت)
                <input
                  ref={fileInput}
                  type="file"
                  accept="application/pdf,.txt,text/plain"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="mt-1 w-full text-sm font-normal"
                />
              </label>
            )}
            {formError ? (
              <p role="alert" className="text-xs text-danger">
                {formError}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-primary-strong px-4 text-sm font-bold text-on-primary disabled:opacity-60"
            >
              {busy ? "در حال ثبت…" : "ثبت سند"}
            </button>
          </form>
        </DashboardPanel>

        <DashboardPanel>
          <PanelHeader title="آزمون جستجو" icon={Search} />
          <form onSubmit={runSearch} className="flex flex-col gap-3">
            <label className="text-xs font-bold">
              عبارت جستجو
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                minLength={2}
                maxLength={300}
                required
                className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold">
                درس (اختیاری)
                <select
                  value={searchSubject}
                  onChange={(event) => setSearchSubject(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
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
                پایه (اختیاری)
                <select
                  value={searchGrade}
                  onChange={(event) => setSearchGrade(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal"
                >
                  <option value="">همه پایه‌ها</option>
                  {GRADES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={searching}
                className="min-h-11 flex-1 rounded-xl border border-border px-4 text-sm font-bold disabled:opacity-60"
              >
                {searching ? "در حال جستجو…" : "جستجو"}
              </button>
              <button
                type="button"
                onClick={clearSearchFilters}
                disabled={!hasSearchFilter}
                className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold disabled:opacity-60"
              >
                پاک کردن فیلترها
              </button>
            </div>
          </form>
          {result ? (
            <div className="mt-4 space-y-3 text-sm">
              {result.disabled ? (
                <p className="text-muted-fg">بازاییابی در حال حاضر غیرفعال است.</p>
              ) : result.citations.length === 0 ? (
                <p className="text-muted-fg">
                  {searchGrade
                    ? "در این پایه نتیجه‌ای نیافت شد؛ فیلتر را بردارید."
                    : searchSubject
                      ? "در این درس نتیجه‌ای نیافت شد؛ فیلتر را بردارید."
                      : "منبع مرتبطی پیدا نشد."}
                </p>
              ) : (
                result.citations.map((citation) => (
                  <div
                    key={`${citation.documentId}-${citation.page ?? "-"}`}
                    className="rounded-xl border border-border/70 p-3"
                  >
                    <p className="font-bold">
                      {citation.title}
                      {citation.page ? ` — ص. ${toFaDigits(citation.page)}` : ""}
                    </p>
                    <p className="text-xs text-muted-fg">
                      امتیاز مشابهت: {toFaDigits(citation.score.toFixed(2))}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </DashboardPanel>
      </div>

      <DashboardPanel className="mt-4">
        <PanelHeader
          title="اسناد"
          icon={BookOpen}
          action={
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border px-3 text-xs font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> تازهسازی
            </button>
          }
        />
        <div className="mb-3 flex flex-wrap gap-3">
          <select
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            aria-label="فیلتر درس"
            className="rounded-xl border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">همه درس‌ها</option>
            {SUBJECTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as KnowledgeStatus | "")
            }
            aria-label="فیلتر وضعیت"
            className="rounded-xl border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">همه وضعیت‌ها</option>
            {(Object.keys(STATUS_LABEL) as KnowledgeStatus[]).map((value) => (
              <option key={value} value={value}>
                {STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
        {loading ? (
          <div className="space-y-2" role="status" aria-label="در حال بارگذاری">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-14 animate-pulse rounded-xl bg-soft/40" />
            ))}
          </div>
        ) : !list || list.items.length === 0 ? (
          <p className="text-sm text-muted-fg">
            هنوز سندی ثبت نشده است. متنی را در بالا اضافه کنید.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {list.items.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center gap-3 py-3">
                <FileText className="h-5 w-5 shrink-0 text-primary-deep" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{document.title}</p>
                  <p className="text-xs text-muted-fg">
                    {getSubjectLabel(document.subject as SubjectId)} • {toFaDigits(document.chunkCount)} تکه
                  </p>
                  {document.errorMessage ? (
                    <p className="text-xs text-danger">{document.errorMessage}</p>
                  ) : null}
                </div>
                <span className="rounded-full bg-soft/60 px-2 py-1 text-xs font-bold">
                  {STATUS_LABEL[document.status]}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshOne(document)}
                  className="min-h-11 rounded-xl px-2 text-xs font-bold"
                  aria-label={`بررسی وضعیت ${document.title}`}
                >
                  بررسی
                </button>
                <button
                  type="button"
                  onClick={() => void reindex(document)}
                  className="min-h-11 rounded-xl px-2 text-xs font-bold"
                  aria-label={`بازسازی ${document.title}`}
                >
                  بازسازی
                </button>
                <button
                  type="button"
                  onClick={() => requestRemove(document)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-danger"
                  aria-label={`حذف ${document.title}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>

      <ConfirmDialog
        open={pendingDeleteDocument !== null}
        title="حذف سند"
        description={
          pendingDeleteDocument
            ? `سند «${pendingDeleteDocument.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف سند"
        busy={deletingDocument}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setPendingDeleteDocument(null)}
      />
    </DashboardPage>
  );
}
