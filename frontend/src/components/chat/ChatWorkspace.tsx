"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { History } from "lucide-react";
import { SUBJECTS, getSubjectsForGrade, type SubjectId } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { useAuth } from "@/contexts/auth-context";
import {
  createConversation,
  deleteConversation,
  exportConversation,
  getConversation,
  getDailyUsage,
  getOcrStatus,
  listConversationsPage,
  sendMessageStream,
  updateConversation,
  uploadAttachment,
} from "@/lib/api/chat";
import {
  CHAT_SIDEBAR_PAGE_SIZE,
  firstPageWindow,
  hasMoreInWindow,
  isCurrentHistoryRequest,
  loadedWindow,
  mergeHistoryHead,
  resolveHistoryItems,
  searchWindow,
  type HistoryWindow,
} from "@/lib/chat/history-paging";
import { ocrStatusLabel, pollOcrStatus } from "@/lib/chat/ocr-status";
import {
  CHAT_INCOMPLETE_RESPONSE_MESSAGE,
  createStallAbortController,
  type StallAbortController,
} from "@/lib/chat/stream-stall";
import { resolveTurnOutcome, runMetaRefresh } from "@/lib/chat/turn-outcome";
import {
  ChatError,
  type ChatToolStatus,
  type Conversation,
  type ConversationSummary,
  type DailyUsage,
} from "@/lib/chat/types";
import { chatErrorState, type ChatErrorState } from "@/lib/chat/error-state";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChatComposer, type ChatComposerPayload } from "./ChatComposer";
import { ChatHistoryError } from "./ChatHistoryError";
import { ChatQuotaBanner } from "./ChatQuotaBanner";
import { ChatSidebar } from "./ChatSidebar";
import { ChatThread } from "./ChatThread";
import { NewChatPanel } from "./NewChatPanel";

type ChatWorkspaceProps = {
  conversationId?: string;
};

function isSubjectId(value: string | null): value is SubjectId {
  return Boolean(value && SUBJECTS.some((item) => item.id === value));
}

type WorkspaceHistoryBannerProps = {
  message: string | null;
  sidebarOpen: boolean;
  onRetry: () => void;
};

/**
 * Mobile mirror of the drawer's history error (#183). While the drawer is
 * open it already shows the same alert, so rendering this one too would
 * announce the failure twice; the banner is therefore hidden until the
 * drawer closes again.
 */
export function WorkspaceHistoryBanner({
  message,
  sidebarOpen,
  onRetry,
}: WorkspaceHistoryBannerProps) {
  if (!message || sidebarOpen) return null;
  return (
    <ChatHistoryError
      message={message}
      onRetry={onRetry}
      className="mx-4 mt-2 lg:hidden"
    />
  );
}

export function ChatWorkspace({ conversationId }: ChatWorkspaceProps) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [summaries, setSummaries] = useState<ConversationSummary[]>([]);
  // #183: query + page live in one window so a search can reset the page
  // functionally, without callbacks depending on the page state.
  const [history, setHistory] = useState<HistoryWindow>({ query: "", page: 1 });
  const [historyTotal, setHistoryTotal] = useState(0);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [pickedSubject, setPickedSubject] = useState<SubjectId | null>(null);
  const [usage, setUsage] = useState<DailyUsage | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [pending, setPending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const ocrPollRef = useRef<AbortController | null>(null);
  // Active chat-stream turn (#38): aborted on thread change/unmount/new
  // turn; superseded turns must not touch state (see handleSend guards).
  const streamTurnRef = useRef<StallAbortController | null>(null);
  const [failedTurn, setFailedTurn] = useState<{
    conversationId: string;
    content: string;
    file: File | null;
  } | null>(null);
  const [toolStatus, setToolStatus] = useState<ChatToolStatus | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletingConversation, setDeletingConversation] = useState(false);
  // One slot for the turn error (#193): message and code always change
  // together, so a stale DAILY_LIMIT cannot suppress the next error.
  const [errorState, setErrorState] = useState<ChatErrorState | null>(null);
  const error = errorState?.message ?? null;
  const errorCode = errorState?.code ?? null;
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const chatSubjects = useMemo((): SubjectId[] => {
    if (user?.profile.subjects.length) return user.profile.subjects;
    if (user?.profile.grade) {
      return getSubjectsForGrade(user.profile.grade, user.profile.track);
    }
    return SUBJECTS.slice(0, 8).map((item) => item.id);
  }, [user]);

  // Latest first-page request wins: a response for a superseded query must
  // not overwrite the newer list (#183).
  const historyRequestRef = useRef(0);
  // Latest committed window for async guards: the `history` captured in a
  // closure is stale by the time a response settles.
  const historyWindowRef = useRef<HistoryWindow>(history);
  useEffect(() => {
    historyWindowRef.current = history;
  }, [history]);
  // In-flight "بیشتر" guard: state alone is too late for double clicks
  // within one tick, the ref blocks the second request immediately.
  const loadingMoreRef = useRef(false);

  /** Page 1 for the current query; the only path that replaces the list
   * (query change and the sidebar's manual retry). */
  const loadFirstPage = useCallback(async () => {
    const seq = ++historyRequestRef.current;
    setLoadingList(true);
    setHistoryError(null);
    try {
      const [nextList, nextUsage] = await Promise.all([
        listConversationsPage({
          q: history.query,
          page: 1,
          pageSize: CHAT_SIDEBAR_PAGE_SIZE,
        }),
        getDailyUsage(),
      ]);
      if (seq !== historyRequestRef.current) return;
      setSummaries(nextList.items);
      setHistoryTotal(nextList.total);
      setUsage(nextUsage);
      // The list now holds exactly page 1: rewind the window too, guarded by
      // query like load-more, so a retry during paging cannot leave "بیشتر"
      // hidden while the next request would skip over unloaded pages (#183).
      setHistory((current) => firstPageWindow(current, history.query));
    } catch (err) {
      if (seq !== historyRequestRef.current) return;
      // Kept as a sidebar error with a manual retry (#183): the error state
      // itself must never re-trigger the request.
      setHistoryError(
        err instanceof ChatError
          ? err.message
          : "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید.",
      );
    } finally {
      if (seq === historyRequestRef.current) setLoadingList(false);
    }
  }, [history.query]);

  useEffect(() => {
    // Kick the first page off the render pass; the seq guard inside
    // loadFirstPage drops a response that settles after the query changed.
    void (async () => {
      await loadFirstPage();
    })();
    return () => {
      historyRequestRef.current += 1;
    };
  }, [loadFirstPage]);

  /** Post-turn metadata refresh (new conversation, quota, renames). It only
   * refreshes the head of the list, so pages loaded with "بیشتر" survive
   * until the query changes (#183). The request captures its window before
   * awaiting: resolving after a search must not merge the old query's rows
   * into the new list. */
  const refreshMeta = useCallback(async () => {
    const request = { seq: historyRequestRef.current, query: history.query };
    const [nextList, nextUsage] = await Promise.all([
      listConversationsPage({
        q: history.query,
        page: 1,
        pageSize: CHAT_SIDEBAR_PAGE_SIZE,
      }),
      getDailyUsage(),
    ]);
    const latest = {
      seq: historyRequestRef.current,
      query: historyWindowRef.current.query,
    };
    if (!isCurrentHistoryRequest(request, latest)) return;
    setSummaries((current) => mergeHistoryHead(current, nextList.items));
    setHistoryTotal(nextList.total);
    setUsage(nextUsage);
  }, [history.query]);

  const querySubject = searchParams.get("subject");
  const draftPrompt = searchParams.get("prompt") ?? "";
  const fallbackSubject: SubjectId = user?.profile.subjects[0] ?? "math";
  const subject: SubjectId = pickedSubject
    ?? (isSubjectId(querySubject) ? querySubject : fallbackSubject);

  const visibleConversation = conversationId ? conversation : null;

  useEffect(() => {
    if (!conversationId) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoadingThread(true);
        setErrorState(null);
        // A retryable failed turn belongs to its own thread (#38).
        setFailedTurn(null);
        const next = await getConversation(conversationId);
        if (!cancelled) setConversation(next);
      } catch (err) {
        if (!cancelled) {
          setConversation(null);
          setErrorState(chatErrorState(err, "گفتگو پیدا نشد."));
          router.replace("/chat");
        }
      } finally {
        if (!cancelled) setLoadingThread(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, router]);

  // Cancel any background OCR poll and in-flight chat stream (#38) on
  // thread change / unmount, mirroring the thread-load `cancelled`
  // pattern above: no setState after leaving. (The retryable failed
  // turn is cleared by the thread-load effect above.)
  useEffect(() => {
    return () => {
      ocrPollRef.current?.abort();
      ocrPollRef.current = null;
      streamTurnRef.current?.abort();
    };
  }, [conversationId]);

  const limitReached = Boolean(usage && usage.used >= usage.limit);

  function cancelOcrPoll() {
    ocrPollRef.current?.abort();
    ocrPollRef.current = null;
  }

  /** Starts a new stream turn (#38), silently cancelling the previous one. */
  function beginStreamTurn(): StallAbortController {
    streamTurnRef.current?.abort();
    const turn = createStallAbortController();
    streamTurnRef.current = turn;
    return turn;
  }

  function isCurrentStreamTurn(turn: StallAbortController): boolean {
    return streamTurnRef.current === turn;
  }

  /** Background OCR poll (#7 review): updates the notice without ever
   * blocking the send; superseded polls are aborted first. */
  function startOcrBackgroundPoll(
    targetConversationId: string,
    attachmentId: string,
  ) {
    cancelOcrPoll();
    const controller = new AbortController();
    ocrPollRef.current = controller;
    setOcrNotice(ocrStatusLabel("pending"));
    void pollOcrStatus(() => getOcrStatus(targetConversationId, attachmentId), {
      signal: controller.signal,
    })
      .then((settled) => {
        if (controller.signal.aborted) return;
        if (settled?.status === "ok") setOcrNotice(null);
        else if (settled) setOcrNotice(ocrStatusLabel(settled.status));
      })
      .catch(() => undefined);
  }

  async function sendTurn(
    conversationId: string,
    content: string,
    file: File | null,
    turn: StallAbortController,
  ): Promise<Conversation> {
    let attachmentIds: string[] | undefined;
    if (file) {
      const uploaded = await uploadAttachment(conversationId, file);
      attachmentIds = [uploaded.id];
      // Async OCR (#7): never block the send on OCR. The server continues
      // with the student's text and reports pending/failed over SSE; a
      // background poll only keeps the notice up to date until it settles.
      // Skipped when this turn was aborted (thread switch) during upload.
      if (!turn.signal.aborted) {
        startOcrBackgroundPoll(conversationId, uploaded.id);
      }
    }

    // Stall watchdog starts at the stream itself (#38): every chunk/event
    // resets it, and an already-aborted turn skips straight to the
    // AbortError the fetch below raises.
    if (!turn.signal.aborted) {
      turn.arm();
      setStreamingText("");
    }
    return sendMessageStream(
      { conversationId, content, attachmentIds },
      {
        onOcr: (status, message) => {
          if (turn.signal.aborted) return;
          turn.touch();
          if (status === "ok") {
            cancelOcrPoll();
            setOcrNotice(null);
          } else {
            if (status === "failed") cancelOcrPoll();
            setOcrNotice(message || ocrStatusLabel(status));
          }
        },
        onToken: (text) => {
          if (turn.signal.aborted) return;
          turn.touch();
          setStreamingText((current) => `${current ?? ""}${text}`);
        },
        onTool: (status) => {
          if (turn.signal.aborted) return;
          turn.touch();
          setToolStatus(status);
        },
        onCitations: () => {
          turn.touch();
        },
      },
      turn.signal,
    );
  }

  async function handleStart(payload: ChatComposerPayload) {
    setErrorState(null);
    setFailedTurn(null);
    cancelOcrPoll();
    setOcrNotice(null);
    setToolStatus(null);
    const turn = beginStreamTurn();
    setPending(true);
    setStreamingText(null);
    try {
      if (!payload.file) {
        const created = await createConversation({
          subject,
          firstMessage: payload.content,
        });
        if (turn.signal.aborted || !isCurrentStreamTurn(turn)) return;
        void runMetaRefresh(refreshMeta);
        setConversation(created);
        setSidebarOpen(false);
        router.push(`/chat/${created.id}`);
        return;
      }

      const created = await createConversation({ subject });
      if (turn.signal.aborted || !isCurrentStreamTurn(turn)) return;
      const updated = await sendTurn(
        created.id,
        payload.content,
        payload.file,
        turn,
      );
      if (turn.signal.aborted || !isCurrentStreamTurn(turn)) return;
      void runMetaRefresh(refreshMeta);
      setConversation(updated);
      setSidebarOpen(false);
      router.push(`/chat/${created.id}`);
    } catch (err) {
      const outcome = resolveTurnOutcome({
        error: err,
        aborted: turn.signal.aborted,
        current: isCurrentStreamTurn(turn),
        stalled: turn.hasStalled(),
      });
      // Aborted/superseded turns stay silent (#38): the visible thread no
      // longer belongs to this turn.
      if (outcome.kind === "silent") return;
      if (outcome.kind === "stall") {
        setErrorState({
          message: CHAT_INCOMPLETE_RESPONSE_MESSAGE,
          code: "LLM_UNAVAILABLE",
        });
        return;
      }
      if (outcome.kind !== "failure") return;
      if (outcome.chatError) {
        setErrorState({
          message: outcome.chatError.message,
          code: outcome.chatError.code,
        });
        if (outcome.chatError.code === "DAILY_LIMIT") {
          void runMetaRefresh(refreshMeta);
        }
      } else {
        setErrorState(
          chatErrorState(err, "شروع گفتگو ناموفق بود. دوباره تلاش کنید."),
        );
      }
    } finally {
      turn.clear();
      if (isCurrentStreamTurn(turn)) {
        streamTurnRef.current = null;
        setPending(false);
        setStreamingText(null);
      }
    }
  }

  async function handleSend(payload: ChatComposerPayload) {
    if (!conversation) return;
    const baseConversation = conversation;
    const turn = beginStreamTurn();
    setFailedTurn(null);
    setErrorState(null);
    cancelOcrPoll();
    setOcrNotice(null);
    setToolStatus(null);
    setPending(true);

    // Optimistic image URL (#38): revoked in `finally` on every outcome
    // (server replacement, restore-on-error, silent abort) so image sends
    // cannot leak object URLs, mirroring ChatComposer's preview cleanup.
    const optimisticUrl = payload.file
      ? URL.createObjectURL(payload.file)
      : null;
    const optimisticUser = {
      id: `temp_${Date.now()}`,
      role: "user" as const,
      content: payload.content,
      createdAt: new Date().toISOString(),
      attachments: payload.file
        ? [
            {
              id: "local",
              mime: payload.file.type,
              sizeBytes: payload.file.size,
              signedUrl: optimisticUrl,
              ocrStatus: "pending" as const,
            },
          ]
        : [],
    };
    setConversation({
      ...baseConversation,
      messages: [...baseConversation.messages, optimisticUser],
    });

    const failedPayload = {
      conversationId: baseConversation.id,
      content: payload.content,
      file: payload.file,
    };

    try {
      const updated = await sendTurn(
        baseConversation.id,
        payload.content,
        payload.file,
        turn,
      );
      // Aborted/superseded while streaming: the visible thread is no
      // longer this turn's — never write its result over the new one.
      if (turn.signal.aborted || !isCurrentStreamTurn(turn)) return;
      setConversation(updated);
      // History/quota refresh is a side effect: its failure must not roll
      // back the tutor reply that already succeeded (#132).
      void runMetaRefresh(refreshMeta);
    } catch (err) {
      const outcome = resolveTurnOutcome({
        error: err,
        aborted: turn.signal.aborted,
        current: isCurrentStreamTurn(turn),
        stalled: turn.hasStalled(),
      });
      if (outcome.kind === "stall") {
        setConversation(baseConversation);
        setErrorState({
          message: CHAT_INCOMPLETE_RESPONSE_MESSAGE,
          code: "LLM_UNAVAILABLE",
        });
        setFailedTurn(failedPayload);
        return;
      }
      // Silent cancel (thread switch / unmount / superseded): no restore,
      // no error banner — state belongs to the new turn/thread.
      if (outcome.kind === "silent") return;
      // A resolved send cannot reach the catch, but the union is not
      // narrowed by control flow alone.
      if (outcome.kind !== "failure") return;
      setConversation(baseConversation);
      if (outcome.chatError) {
        setErrorState({
          message: outcome.chatError.message,
          code: outcome.chatError.code,
        });
        if (outcome.chatError.code === "LLM_UNAVAILABLE") {
          setFailedTurn(failedPayload);
        }
        if (outcome.chatError.code === "DAILY_LIMIT") {
          void runMetaRefresh(refreshMeta);
        }
      } else {
        // Non-ChatError here is a transport failure mid-stream (e.g.
        // network dropped): retryable with the same payload.
        setErrorState(
          chatErrorState(err, "ارسال پیام ناموفق بود. دوباره تلاش کنید."),
        );
        setFailedTurn(failedPayload);
      }
    } finally {
      turn.clear();
      if (optimisticUrl) URL.revokeObjectURL(optimisticUrl);
      if (isCurrentStreamTurn(turn)) {
        streamTurnRef.current = null;
        setPending(false);
        setStreamingText(null);
      }
    }
  }

  /** Resends the last failed turn (#38) without duplicating the user
   * message: the failed attempt already restored the pre-send thread, so
   * `handleSend` re-adds the optimistic message exactly once. */
  async function handleRetry() {
    if (!failedTurn || pending) return;
    if (conversationId !== failedTurn.conversationId) {
      setFailedTurn(null);
      return;
    }
    await handleSend({ content: failedTurn.content, file: failedTurn.file });
  }

  // #42: the export used to swallow failures silently; a failed download
  // now shows an inline error with the retry hint.
  async function handleExport() {
    if (!conversationId || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      await exportConversation(conversationId);
    } catch {
      setExportError("خروجی گفتگو ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setExporting(false);
    }
  }

  async function handleRename(id: string, title: string) {
    try {
      const updated = await updateConversation(id, { title });
      setSummaries((current) =>
        current.map((item) => (item.id === id ? { ...item, title: updated.title } : item)),
      );
      if (conversationId === id) {
        setConversation((current) => (current ? { ...current, title: updated.title } : current));
      }
    } catch (err) {
      setErrorState(
        chatErrorState(err, "تغییر نام ناموفق بود. دوباره تلاش کنید."),
      );
    }
  }

  async function handleArchive(id: string) {
    try {
      await updateConversation(id, { archived: true });
      setSummaries((current) => current.filter((item) => item.id !== id));
      await refreshMeta();
      if (conversationId === id) {
        setConversation(null);
        router.push("/chat");
      }
    } catch (err) {
      setErrorState(
        chatErrorState(err, "بایگانی ناموفق بود. دوباره تلاش کنید."),
      );
    }
  }

  /** Debounced from the sidebar (#112/#183). Only advances the query window;
   * `loadFirstPage` is the single fetch path, so one search cannot fan out
   * into duplicate requests. The updater resets to page 1 only when the
   * query really changes and never reads the current page.
   */
  const handleSearch = useCallback((query: string) => {
    setHistory((current) => searchWindow(current, query));
  }, []);

  async function handleLoadMore() {
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const { query, page } = history;
    const seq = historyRequestRef.current;
    try {
      const result = await listConversationsPage({
        q: query,
        page: page + 1,
        pageSize: CHAT_SIDEBAR_PAGE_SIZE,
      });
      // The query changed while this page was in flight: drop it instead of
      // mixing two searches (#183).
      if (seq !== historyRequestRef.current) return;
      setSummaries((current) =>
        resolveHistoryItems(current, result.items, "append"),
      );
      setHistoryTotal(result.total);
      setHistory((current) =>
        current.query === query ? loadedWindow(current, result.page) : current,
      );
    } catch (err) {
      // A failure from a superseded window must not surface over the new one.
      if (seq !== historyRequestRef.current) return;
      setErrorState(
        chatErrorState(err, "بارگذاری بیشتر ناموفق بود. دوباره تلاش کنید."),
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }

  function requestDelete(id: string) {
    const title =
      summaries.find((item) => item.id === id)?.title ??
      (conversationId === id ? conversation?.title : undefined) ??
      "گفتگو";
    setPendingDelete({ id, title });
  }

  async function confirmDelete() {
    if (!pendingDelete || deletingConversation) return;
    const target = pendingDelete;
    setDeletingConversation(true);
    setErrorState(null);
    try {
      await deleteConversation(target.id);
      setSummaries((current) => current.filter((item) => item.id !== target.id));
      await refreshMeta();
      setPendingDelete(null);
      if (conversationId === target.id) {
        setConversation(null);
        router.push("/chat");
      }
    } catch (err) {
      setErrorState(
        chatErrorState(err, "حذف گفتگو ناموفق بود. دوباره تلاش کنید."),
      );
      setPendingDelete(null);
    } finally {
      setDeletingConversation(false);
    }
  }

  const subjectLabel =
    SUBJECTS.find((s) => s.id === visibleConversation?.subject)?.label ?? "درس";

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 bg-surface/80 px-4 py-2.5 lg:hidden">
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold"
            onClick={() => setSidebarOpen(true)}
          >
            <History className="h-4 w-4 text-primary-deep" aria-hidden />
            تاریخچه
          </button>
          <div className="flex items-center gap-2">
            {conversationId ? (
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={exporting}
                className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? "در حال دریافت…" : "دریافت متن"}
              </button>
            ) : null}
            <p className="text-xs text-muted-fg">
              {loadingList ? "…" : `${toFaDigits(summaries.length)} گفتگو`}
            </p>
          </div>
        </div>

        {/* Mobile reaches the history through a drawer: a failed list load
            also surfaces here, with its retry, while the drawer is closed. */}
        <WorkspaceHistoryBanner
          message={historyError}
          sidebarOpen={sidebarOpen}
          onRetry={() => void loadFirstPage()}
        />

        {exportError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 border-b border-danger/30 bg-danger-soft px-4 py-2 text-sm text-danger-deep"
          >
            <span className="min-w-0 flex-1">{exportError}</span>
            <button
              type="button"
              className="btn-secondary btn-compact"
              disabled={exporting}
              onClick={() => void handleExport()}
            >
              {exporting ? "در حال دریافت…" : "تلاش دوباره"}
            </button>
          </div>
        ) : null}

        {error || limitReached ? (
          <ChatQuotaBanner
            usage={usage}
            error={error}
            errorCode={errorCode}
            onRetry={
              failedTurn && failedTurn.conversationId === conversationId
                ? () => void handleRetry()
                : undefined
            }
          />
        ) : null}

        {conversationId && loadingThread ? (
          <div className="flex flex-1 items-center justify-center">
            <div
              className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
              role="status"
              aria-label="در حال بارگذاری گفتگو"
            />
          </div>
        ) : visibleConversation ? (
          <>
            <ChatThread
              messages={visibleConversation.messages}
              pending={pending}
              streamingText={streamingText}
              ocrNotice={ocrNotice}
              toolStatus={toolStatus}
              title={visibleConversation.title}
              subjectLabel={subjectLabel}
            />
            <ChatComposer
              pending={pending}
              disabled={limitReached}
              onSend={handleSend}
            />
          </>
        ) : (
          <NewChatPanel
            subject={subject}
            subjects={chatSubjects}
            onSubjectChange={setPickedSubject}
            pending={pending}
            disabled={limitReached}
            draftPrompt={draftPrompt}
            onStart={handleStart}
          />
        )}
      </div>

      <ChatSidebar
        items={summaries}
        activeId={conversationId ?? null}
        usage={usage}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={(id) => {
          setSidebarOpen(false);
          router.push(`/chat/${id}`);
        }}
        onNew={() => {
          setSidebarOpen(false);
          setConversation(null);
          setErrorState(null);
          router.push("/chat");
        }}
        onDelete={requestDelete}
        onRename={(id, title) => void handleRename(id, title)}
        onArchive={(id) => void handleArchive(id)}
        onSearch={handleSearch}
        searchError={historyError}
        onRetrySearch={() => void loadFirstPage()}
        onLoadMore={() => void handleLoadMore()}
        hasMore={hasMoreInWindow(history, historyTotal)}
        loadingMore={loadingMore}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="حذف گفتگو"
        description={
          pendingDelete
            ? `گفتگو «${pendingDelete.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف گفتگو"
        busy={deletingConversation}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
