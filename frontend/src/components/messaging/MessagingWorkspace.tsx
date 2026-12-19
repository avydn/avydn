"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import {
  listMessages,
  listThreads,
  markThreadRead,
  openSupportThread,
  sendMessage,
} from "@/lib/api/messaging";
import { MessagingError, type DirectMessage, type ThreadSummary } from "@/lib/messaging/types";
import { mergeOptimisticMessages } from "@/lib/messaging/optimistic-merge";
import { pollDelay, startPollTimer } from "@/lib/messaging/poll-backoff";
import { retryAction, type RetryKind } from "@/lib/messaging/retry";
import { sendInThread } from "@/lib/messaging/send-in-thread";
import { startSupportThread } from "@/lib/messaging/start-thread";
import { DashboardPage, DashboardSkeleton } from "@/components/dashboard/ui";
import { ErrorState } from "@/components/ui/ErrorState";
import { MessagePane } from "./MessagePane";
import { ThreadList } from "./ThreadList";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof MessagingError ? error.message : fallback;
}

export function MessagingWorkspace() {
  const { user } = useAuth();
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [retryKind, setRetryKind] = useState<RetryKind>("load");
  const [mobilePane, setMobilePane] = useState(false);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failureCount = useRef(0);
  // Guards against an older thread's response landing after a newer request.
  const messagesSeq = useRef(0);

  const refreshThreads = useCallback(async () => {
    const next = await listThreads();
    setThreads(next);
    return next;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve()
      .then(async () => {
        const next = await refreshThreads();
        if (!cancelled && next.length > 0) setActiveId((current) => current ?? next[0].id);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRetryKind("load");
          setError(messageOf(err, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, refreshThreads]);

  /**
   * Loads one thread's messages (#191).
   *
   * `silent` is the poll path: no skeleton, no error banner, and the response
   * is merged with the optimistic `pending-*` rows instead of overwriting
   * them. A non-silent load (first open, thread change, retry) owns the pane:
   * it clears the previous thread's messages up front and shows the skeleton.
   * Resolves whether the load succeeded so the poll can drive its backoff.
   */
  const loadMessages = useCallback(
    async (threadId: string, { silent = false }: { silent?: boolean } = {}): Promise<boolean> => {
      const requestId = ++messagesSeq.current;
      if (!silent) {
        setMessagesLoading(true);
        setMessagesError(null);
        setMessages([]);
      }
      try {
        const next = await listMessages(threadId);
        if (requestId !== messagesSeq.current) return false;
        setMessages((current) =>
          silent ? mergeOptimisticMessages(next, current) : next,
        );
        setMessagesError(null);
        // Whatever failed before, a loaded thread is the retry target now.
        setRetryKind("load");
        setThreads((current) =>
          current.map((thread) =>
            thread.id === threadId ? { ...thread, unreadCount: 0 } : thread,
          ),
        );
        return true;
      } catch (err) {
        if (requestId !== messagesSeq.current) return false;
        if (!silent) {
          setMessages([]);
          setMessagesError(messageOf(err, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید."));
        }
        return false;
      } finally {
        if (!silent && requestId === messagesSeq.current) setMessagesLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!activeId) return;
    void Promise.resolve().then(() => loadMessages(activeId));
  }, [activeId, loadMessages]);

  // Poll only while the tab is visible; back off after repeated failures.
  // The chain re-reads failureCount after every attempt, so the delay really
  // grows 4s -> 8s -> 16s -> 30s and drops back to 4s on the next success.
  useEffect(() => {
    if (!activeId) return;
    let stopped = false;
    failureCount.current = 0;
    const stop = startPollTimer({
      poll: async () => {
        if (stopped) return;
        const loaded = await loadMessages(activeId, { silent: true });
        let threadsOk = true;
        try {
          await refreshThreads();
        } catch {
          threadsOk = false;
        }
        if (stopped) return;
        failureCount.current = loaded && threadsOk ? 0 : failureCount.current + 1;
      },
      nextDelay: () => pollDelay(failureCount.current),
      isVisible: () => document.visibilityState === "visible",
    });
    return () => {
      stopped = true;
      stop();
    };
  }, [activeId, loadMessages, refreshThreads]);

  useEffect(() => {
    if (!activeId) return;
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      void markThreadRead(activeId).catch(() => undefined);
    }, 800);
    return () => {
      if (readTimer.current) clearTimeout(readTimer.current);
    };
  }, [activeId, messages.length]);

  /** Empty inbox: create the support thread and select it (#190). */
  async function handleStart(): Promise<void> {
    if (starting) return;
    setStarting(true);
    setError(null);
    const outcome = await startSupportThread(openSupportThread);
    if (outcome.status === "started") {
      const thread = outcome.thread;
      setThreads((current) =>
        current.some((item) => item.id === thread.id)
          ? current.map((item) => (item.id === thread.id ? thread : item))
          : [thread, ...current],
      );
      setMessages([]);
      setActiveId(thread.id);
      setMobilePane(true);
      setRetryKind("load");
    } else {
      setRetryKind("start");
      setError(messageOf(outcome.error, "باز کردن گفتگو ناموفق بود. دوباره تلاش کنید."));
    }
    setStarting(false);
  }

  async function handleSend(content: string): Promise<boolean> {
    const optimistic: DirectMessage = {
      id: `pending-${Date.now()}`,
      senderId: user?.id ?? "",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, optimistic]);
    setSending(true);
    setError(null);
    try {
      // Without a selected thread, the support thread is opened first and
      // the typed content is sent into it (#116/#190).
      const { threadId, message } = await sendInThread({
        activeId,
        content,
        openThread: openSupportThread,
        send: sendMessage,
      });
      setMessages((current) =>
        current.map((item) => (item.id === optimistic.id ? message : item)),
      );
      if (!activeId) {
        setActiveId(threadId);
        setMobilePane(true);
        // The activeId effect reloads the thread (welcome + sent message).
      }
      // The message is saved; a thread-list refresh failure must not turn
      // this into a "failed" send that restores the draft (#129).
      await refreshThreads().catch(() => undefined);
      return true;
    } catch (err) {
      // `false` keeps the typed text in the composer (#129).
      setMessages((current) => current.filter((item) => item.id !== optimistic.id));
      setRetryKind("load");
      setError(messageOf(err, "ارسال پیام ناموفق بود. دوباره تلاش کنید."));
      return false;
    } finally {
      setSending(false);
    }
  }

  const active = threads.find((thread) => thread.id === activeId) ?? null;

  function retryLoad() {
    setError(null);
    setLoading(true);
    void refreshThreads()
      .then((next) => {
        if (next.length > 0) setActiveId((current) => current ?? next[0].id);
      })
      .catch((err: unknown) => {
        setRetryKind("load");
        setError(messageOf(err, "بارگذاری پیام‌ها ناموفق بود."));
      })
      .finally(() => setLoading(false));
  }

  function retryMessages() {
    if (activeId) void loadMessages(activeId);
  }

  function retryFailed() {
    if (retryAction(retryKind, threads.length > 0) === "start") {
      void handleStart();
      return;
    }
    retryLoad();
  }

  if (loading) {
    return <DashboardSkeleton label="در حال بارگذاری پیام‌ها" />;
  }

  return (
    <DashboardPage className="!py-0 lg:!py-6">
      {error ? (
        <ErrorState message={error} onRetry={retryFailed} className="mb-3" />
      ) : null}
      <div className="grid h-[calc(100dvh-8rem)] min-h-0 overflow-hidden rounded-2xl border border-border/70 bg-surface/80 lg:h-[calc(100dvh-11rem)] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside
          className={`${
            mobilePane ? "hidden" : "flex"
          } min-h-0 flex-col border-e border-border/70 lg:flex`}
        >
          <div className="border-b border-border/70 px-4 py-3">
            <h1 className="text-base font-extrabold">پیام‌ها</h1>
            <p className="text-[11px] text-muted-fg">پشتیبانی دمو</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ThreadList
              threads={threads}
              activeId={activeId}
              starting={starting}
              onStart={() => void handleStart()}
              onSelect={(id) => {
                setMessages([]);
                setActiveId(id);
                setMobilePane(true);
              }}
            />
          </div>
        </aside>
        <div
          className={`${mobilePane ? "flex" : "hidden lg:flex"} min-h-0 flex-col`}
        >
          <MessagePane
            thread={active}
            messages={messages}
            currentUserId={user?.id ?? null}
            loading={messagesLoading}
            error={messagesError}
            onRetry={retryMessages}
            sending={sending}
            onSend={handleSend}
            onBack={() => setMobilePane(false)}
          />
        </div>
      </div>
    </DashboardPage>
  );
}
