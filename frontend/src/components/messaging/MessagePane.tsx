"use client";

import { useEffect, useRef } from "react";
import {
  COMPOSER_AWAITING_THREAD_PLACEHOLDER,
  EMPTY_THREAD_PANE_MESSAGE,
} from "@/lib/messaging/empty-inbox";
import type { DirectMessage, ThreadSummary } from "@/lib/messaging/types";
import { ErrorState } from "@/components/ui/ErrorState";
import { MessageComposer } from "./MessageComposer";

type MessagePaneProps = {
  thread: ThreadSummary | null;
  messages: DirectMessage[];
  currentUserId: string | null;
  loading: boolean;
  /** Message-load failure; kept inside the pane so the thread header stays. */
  error?: string | null;
  onRetry?: () => void;
  sending: boolean;
  onSend: (content: string) => Promise<boolean>;
  onBack: () => void;
};

export function MessagePane({
  thread,
  messages,
  currentUserId,
  loading,
  error = null,
  onRetry,
  sending,
  onSend,
  onBack,
}: MessagePaneProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="متن گفتگو">
      <header className="flex min-h-14 items-center gap-2 border-b border-border/70 px-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-11 rounded-xl px-2 text-sm font-bold lg:hidden"
          aria-label="بازگشت به فهرست گفتگو‌ها"
        >
          ←
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-extrabold">
            {thread?.subject ?? "پشتیبانی (دمو)"}
          </h2>
          <p className="text-[11px] text-muted-fg">
            پشتیبانی دمو — پاسخ‌ها خودکار و آزمایشی‌اند
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="space-y-2" role="status" aria-label="در حال بارگذاری پیام‌ها">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-12 animate-pulse rounded-xl bg-soft/40" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-fg">
            {thread
              ? "هنوز پیامی وجود ندارد. اولین پیام را بفرستید تا گفتگو با پشتیبانی شروع شود."
              : EMPTY_THREAD_PANE_MESSAGE}
          </p>
        ) : (
          <ul className="mx-auto flex max-w-3xl flex-col gap-3">
            {messages.map((message) => {
              const mine = message.senderId === currentUserId;
              return (
                <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 ${
                      mine
                        ? "rounded-ee-md bg-primary-strong text-on-primary"
                        : "rounded-es-md border border-border/70 bg-surface"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    <time
                      className={`mt-1 block text-[10px] ${mine ? "text-on-primary/90" : "text-muted-fg"}`}
                      dateTime={message.createdAt}
                    >
                      {new Intl.DateTimeFormat("fa-IR", {
                        hour: "numeric",
                        minute: "2-digit",
                      }).format(new Date(message.createdAt))}
                    </time>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>

      <MessageComposer
        onSend={onSend}
        disabled={sending || !thread}
        placeholder={thread ? "پیام خود را بنویسید…" : COMPOSER_AWAITING_THREAD_PLACEHOLDER}
      />
    </section>
  );
}
