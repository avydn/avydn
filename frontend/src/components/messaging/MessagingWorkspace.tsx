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
import {
  beginLoad,
  invalidateLoads,
  isCurrentLoad,
  nextPollFailures,
  type LoadOutcome,
} from "@/lib/messaging/message-load";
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
  // Thread of the newest request, so a confirmed send only invalidates its own.
  const requestThread = useRef<string | null>(null);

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
   * Resolves what the load meant for the poll backoff; a response superseded
   * by a newer request resolves `superseded` and touches nothing.
   */
  const loadMessages = useCallback(
    async (
      threadId: string,
      { silent = false }: { silent?: boolean } = {},
    ): Promise<LoadOutcome> => {
      const requestId = beginLoad(messagesSeq);
      requestThread.current = threadId;
      if (!silent) {
        setMessagesLoading(true);
        setMessagesError(null);
        setMessages([]);
      }
      try {
        const next = await listMessages(threadId);
        if (!isCurrentLoad(messagesSeq, requestId)) return "superseded";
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
        return "ok";
      } catch (err) {
        if (!isCurrentLoad(messagesSeq, requestId)) return "superseded";
        if (!silent) {
          setMessages([]);
          setMessagesError(messageOf(err, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید."));
        }
        return "failed";
      } finally {
        // The newest request owns the skeleton, silent or not: a poll that
        // superseded a slow non-silent load must still clear it (#191).
        if (isCurrentLoad(messagesSeq, requestId)) setMessagesLoading(false);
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
        const outcome = await loadMessages(activeId, { silent: true });
        let threadsOk = true;
        try {
          await refreshThreads();
        } catch {
          threadsOk = false;
        }
        if (stopped) return;
        failureCount.current = nextPollFailures(failureCount.current, outcome, threadsOk);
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
      // Same-thread: keep the pane (the load effect would not re-run anyway).
      if (thread.id !== activeId) {
        // Invalidate the previous thread's in-flight response before switching,
        // so it cannot land between commit and the new effect.
        invalidateLoads(messagesSeq);
        setMessages([]);
        setActiveId(thread.id);
      }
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
      // A poll snapshot taken before the send was saved must not drop the
      // confirmed message: invalidate it (and its skeleton) while the newest
      // request still belongs to the thread we sent into. The poll counts
      // that as `superseded`, not as a failure (see nextPollFailures).
      if (requestThread.current === threadId) {
        invalidateLoads(messagesSeq);
        setMessagesLoading(false);
      }
      setMessages((current) => {
        // The invalidated load may have cleared the pane already: keep the
        // confirmed message visible either way.
        if (current.some((item) => item.id === message.id)) return current;
        if (current.some((item) => item.id === optimistic.id)) {
          return current.map((item) => (item.id === optimistic.id ? message : item));
        }
        return [...current, message];
      });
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
                // Re-selecting the active thread keeps the pane: activeId does
                // not change, so the load effect would never refill it.
                if (id !== activeId) {
                  // Synchronously invalidate the old thread's in-flight poll.
                  invalidateLoads(messagesSeq);
                  setMessages([]);
                  setActiveId(id);
                }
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
