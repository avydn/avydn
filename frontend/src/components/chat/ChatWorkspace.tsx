"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { History } from "lucide-react";
import { SUBJECTS, getSubjectsForGrade, type SubjectId } from "@/lib/auth/types";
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
import { ocrStatusLabel, pollOcrStatus } from "@/lib/chat/ocr-status";
import {
  ChatError,
  type ChatErrorCode,
  type ChatToolStatus,
  type Conversation,
  type ConversationSummary,
  type DailyUsage,
} from "@/lib/chat/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChatComposer, type ChatComposerPayload } from "./ChatComposer";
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

export function ChatWorkspace({ conversationId }: ChatWorkspaceProps) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [summaries, setSummaries] = useState<ConversationSummary[]>([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [pickedSubject, setPickedSubject] = useState<SubjectId | null>(null);
  const [usage, setUsage] = useState<DailyUsage | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [pending, setPending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const ocrPollRef = useRef<AbortController | null>(null);
  const [toolStatus, setToolStatus] = useState<ChatToolStatus | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ChatErrorCode | null>(null);

  const chatSubjects = useMemo((): SubjectId[] => {
    if (user?.profile.subjects.length) return user.profile.subjects;
    if (user?.profile.grade) {
      return getSubjectsForGrade(user.profile.grade, user.profile.track);
    }
    return SUBJECTS.slice(0, 8).map((item) => item.id);
  }, [user]);

  const refreshMeta = useCallback(async () => {
    const [nextList, nextUsage] = await Promise.all([
      listConversationsPage({ q: historyQuery, page: 1, pageSize: 20 }),
      getDailyUsage(),
    ]);
    setSummaries(nextList.items);
    setHistoryTotal(nextList.total);
    setHistoryPage(1);
    setUsage(nextUsage);
  }, [historyQuery]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingList(true);
        await refreshMeta();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ChatError ? err.message : "بارگذاری تاریخچه ناموفق بود.");
          setErrorCode(err instanceof ChatError ? err.code : null);
        }
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshMeta]);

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
        setError(null);
        setErrorCode(null);
        const next = await getConversation(conversationId);
        if (!cancelled) setConversation(next);
      } catch (err) {
        if (!cancelled) {
          setConversation(null);
          setError(err instanceof ChatError ? err.message : "گفتگو پیدا نشد.");
          setErrorCode(err instanceof ChatError ? err.code : null);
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

  // Cancel any background OCR poll on thread change / unmount, mirroring
  // the thread-load `cancelled` pattern above: no setState after leaving.
  useEffect(() => {
    return () => {
      ocrPollRef.current?.abort();
      ocrPollRef.current = null;
    };
  }, [conversationId]);

  const limitReached = Boolean(usage && usage.used >= usage.limit);

  function cancelOcrPoll() {
    ocrPollRef.current?.abort();
    ocrPollRef.current = null;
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
  ): Promise<Conversation> {
    let attachmentIds: string[] | undefined;
    if (file) {
      const uploaded = await uploadAttachment(conversationId, file);
      attachmentIds = [uploaded.id];
      // Async OCR (#7): never block the send on OCR. The server continues
      // with the student's text and reports pending/failed over SSE; a
      // background poll only keeps the notice up to date until it settles.
      startOcrBackgroundPoll(conversationId, uploaded.id);
    }

    setStreamingText("");
    return sendMessageStream(
      { conversationId, content, attachmentIds },
      {
        onOcr: (status, message) => {
          if (status === "ok") {
            cancelOcrPoll();
            setOcrNotice(null);
          } else {
            if (status === "failed") cancelOcrPoll();
            setOcrNotice(message || ocrStatusLabel(status));
          }
        },
        onToken: (text) => {
          setStreamingText((current) => `${current ?? ""}${text}`);
        },
        onTool: (status) => setToolStatus(status),
      },
    );
  }

  async function handleStart(payload: ChatComposerPayload) {
    setError(null);
    setErrorCode(null);
    cancelOcrPoll();
    setOcrNotice(null);
    setToolStatus(null);
    setPending(true);
    setStreamingText(null);
    try {
      if (!payload.file) {
        const created = await createConversation({
          subject,
          firstMessage: payload.content,
        });
        await refreshMeta();
        setConversation(created);
        setSidebarOpen(false);
        router.push(`/chat/${created.id}`);
        return;
      }

      const created = await createConversation({ subject });
      const updated = await sendTurn(
        created.id,
        payload.content,
        payload.file,
      );
      await refreshMeta();
      setConversation(updated);
      setSidebarOpen(false);
      router.push(`/chat/${created.id}`);
    } catch (err) {
      if (err instanceof ChatError) {
        setError(err.message);
        setErrorCode(err.code);
        if (err.code === "DAILY_LIMIT") await refreshMeta();
      } else {
        setError("شروع گفتگو ناموفق بود.");
      }
    } finally {
      setPending(false);
      setStreamingText(null);
    }
  }

  async function handleSend(payload: ChatComposerPayload) {
    if (!conversation) return;
    setError(null);
    setErrorCode(null);
    cancelOcrPoll();
    setOcrNotice(null);
    setToolStatus(null);
    setPending(true);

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
              signedUrl: URL.createObjectURL(payload.file),
              ocrStatus: "pending" as const,
            },
          ]
        : [],
    };
    setConversation({
      ...conversation,
      messages: [...conversation.messages, optimisticUser],
    });

    try {
      const updated = await sendTurn(
        conversation.id,
        payload.content,
        payload.file,
      );
      setConversation(updated);
      await refreshMeta();
    } catch (err) {
      setConversation(conversation);
      if (err instanceof ChatError) {
        setError(err.message);
        setErrorCode(err.code);
        if (err.code === "DAILY_LIMIT") await refreshMeta();
      } else {
        setError("ارسال پیام ناموفق بود.");
      }
    } finally {
      setPending(false);
      setStreamingText(null);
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
      setError(err instanceof ChatError ? err.message : "تغییر نام ناموفق بود.");
    }
  }

  async function handleArchive(id: string) {
    try {
      await updateConversation(id, { archived: true });
      await refreshMeta();
      if (conversationId === id) {
        setConversation(null);
        router.push("/chat");
      }
    } catch (err) {
      setError(err instanceof ChatError ? err.message : "بایگانی ناموفق بود.");
    }
  }

  async function handleSearch(query: string) {
    setHistoryQuery(query);
    try {
      const result = await listConversationsPage({ q: query, page: 1, pageSize: 20 });
      setSummaries(result.items);
      setHistoryTotal(result.total);
      setHistoryPage(1);
    } catch (err) {
      setError(err instanceof ChatError ? err.message : "جستجو ناموفق بود.");
    }
  }

  async function handleLoadMore() {
    const page = historyPage + 1;
    try {
      const result = await listConversationsPage({
        q: historyQuery,
        page,
        pageSize: 20,
      });
      setSummaries((current) => [...current, ...result.items]);
      setHistoryPage(page);
      setHistoryTotal(result.total);
    } catch (err) {
      setError(err instanceof ChatError ? err.message : "بارگذاری بیشتر ناموفق بود.");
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
    setError(null);
    setErrorCode(null);
    try {
      await deleteConversation(target.id);
      await refreshMeta();
      setPendingDelete(null);
      if (conversationId === target.id) {
        setConversation(null);
        router.push("/chat");
      }
    } catch (err) {
      setError(err instanceof ChatError ? err.message : "حذف گفتگو ناموفق بود.");
      setErrorCode(err instanceof ChatError ? err.code : null);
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
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold"
            onClick={() => setSidebarOpen(true)}
          >
            <History className="h-4 w-4 text-primary-deep" aria-hidden />
            تاریخچه
          </button>
          <div className="flex items-center gap-2">
            {conversationId ? (
              <button
                type="button"
                onClick={() => void exportConversation(conversationId).catch(() => undefined)}
                className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-xs font-bold"
              >
                دریافت متن
              </button>
            ) : null}
            <p className="text-xs text-muted-fg">
              {loadingList ? "…" : `${summaries.length} گفتگو`}
            </p>
          </div>
        </div>

        {error || limitReached ? (
          <ChatQuotaBanner usage={usage} error={error} errorCode={errorCode} />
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
          setError(null);
          setErrorCode(null);
          router.push("/chat");
        }}
        onDelete={requestDelete}
        onRename={(id, title) => void handleRename(id, title)}
        onArchive={(id) => void handleArchive(id)}
        onSearch={(query) => void handleSearch(query)}
        onLoadMore={() => void handleLoadMore()}
        hasMore={summaries.length < historyTotal}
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
