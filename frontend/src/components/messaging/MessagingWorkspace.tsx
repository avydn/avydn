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
import { pollDelay, startPollTimer } from "@/lib/messaging/poll-backoff";
import { sendFirstMessage } from "@/lib/messaging/first-send";
import { startSupportThread } from "@/lib/messaging/start-thread";
import { DashboardPage, DashboardSkeleton } from "@/components/dashboard/ui";
import { ErrorState } from "@/components/ui/ErrorState";
import { MessagePane } from "./MessagePane";
import { ThreadList } from "./ThreadList";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof MessagingError ? error.message : fallback;
}

type RetryKind = "load" | "start";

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
  const [retryKind, setRetryKind] = useState<RetryKind>("load");
  const [mobilePane, setMobilePane] = useState(false);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failureCount = useRef(0);

  const refreshThreads = useCallback(async () => {
    const next = await listThreads();
    setThreads(next);
    failureCount.current = 0;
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

  const loadMessages = useCallback(async (threadId: string) => {
    setMessagesLoading(true);
    try {
      setMessages(await listMessages(threadId));
      setThreads((current) =>
        current.map((thread) => (thread.id === threadId ? { ...thread, unreadCount: 0 } : thread)),
      );
    } catch (err) {
      setError(messageOf(err, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeId) return;
    void Promise.resolve().then(() => loadMessages(activeId));
  }, [activeId, loadMessages]);

  // Poll only while the tab is visible; back off after repeated failures.
  useEffect(() => {
    if (!activeId) return;
    return startPollTimer({
      poll: async () => {
        try {
          await loadMessages(activeId);
          const next = await refreshThreads();
          if (next.some((thread) => thread.id === activeId)) failureCount.current = 0;
        } catch {
          failureCount.current += 1;
        }
      },
      nextDelay: () => pollDelay(failureCount.current),
      isVisible: () => document.visibilityState === "visible",
    });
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
      setActiveId(thread.id);
      setMobilePane(true);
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
      if (!activeId) {
        // Defensive path: a send without a selected thread must open the
        // support thread first and then send the typed content (#116/#190).
        const { threadId, message } = await sendFirstMessage({
          content,
          openThread: openSupportThread,
          send: sendMessage,
        });
        setMessages((current) =>
          current.map((item) => (item.id === optimistic.id ? message : item)),
        );
        setActiveId(threadId);
        setMobilePane(true);
        // The activeId effect reloads the thread (welcome + sent message).
        await refreshThreads().catch(() => undefined);
        return true;
      }
      const saved = await sendMessage(activeId, content);
      setMessages((current) =>
        current.map((item) => (item.id === optimistic.id ? saved : item)),
      );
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
  const emptyInbox = threads.length === 0;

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

  function retryFailed() {
    if (retryKind === "start") {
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
                setActiveId(id);
                setMobilePane(true);
              }}
            />
          </div>
        </aside>
        <div
          className={`${
            mobilePane || !emptyInbox ? "flex" : "hidden lg:flex"
          } min-h-0 flex-col`}
        >
          <MessagePane
            thread={active}
            messages={messages}
            currentUserId={user?.id ?? null}
            loading={messagesLoading}
            sending={sending}
            onSend={handleSend}
            onBack={() => setMobilePane(false)}
          />
        </div>
      </div>
    </DashboardPage>
  );
}
