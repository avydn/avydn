"use client";

import { MessageSquare } from "lucide-react";
import type { ThreadSummary } from "@/lib/messaging/types";

type ThreadListProps = {
  threads: ThreadSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
};

export function ThreadList({ threads, activeId, onSelect }: ThreadListProps) {
  if (threads.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-fg">
        هنوز گفتگویی ندارید. یک پیام بفرستید تا پشتیبانی دمو پاسخ دهد.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border/60" aria-label="گفتگو‌ها">
      {threads.map((thread) => (
        <li key={thread.id}>
          <button
            type="button"
            onClick={() => onSelect(thread.id)}
            aria-current={activeId === thread.id ? "true" : undefined}
            className={`flex w-full min-h-16 items-start gap-3 px-4 py-3 text-start transition hover:bg-soft/50 ${
              activeId === thread.id ? "bg-soft/70" : ""
            }`}
          >
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-deep">
              <MessageSquare className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-extrabold">{thread.subject}</span>
                {thread.unreadCount > 0 ? (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-extrabold text-on-primary">
                    {thread.unreadCount}
                  </span>
                ) : null}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-fg">
                {thread.preview || "پیامی وجود ندارد"}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
