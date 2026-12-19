"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowDown, BookOpen, Sparkles } from "lucide-react";
import type {
  ChatCitation,
  ChatMessage,
  ChatMessageMeta,
  ChatToolStatus,
} from "@/lib/chat/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { isNearBottom, resolveScrollBehavior } from "@/lib/chat/autoscroll";

type ChatThreadProps = {
  messages: ChatMessage[];
  pending: boolean;
  streamingText: string | null;
  title: string;
  subjectLabel: string;
  ocrNotice?: string | null;
  toolStatus?: ChatToolStatus | null;
};

const TOOL_LABEL: Record<string, string> = {
  search_textbook: "جستجو در دانشنامه",
  get_my_weak_topics: "بررسی نقاط ضعف",
  get_my_tasks: "بررسی تسک‌ها",
  get_my_study_stats: "بررسی زمان مطالعه",
  get_my_exam_history: "بررسی آزمون‌ها",
};

function citationsOf(message: ChatMessage): ChatCitation[] {
  const meta = message.metaJson as ChatMessageMeta | null | undefined;
  if (!meta || typeof meta !== "object" || !Array.isArray(meta.citations)) return [];
  return meta.citations.filter(
    (item) =>
      item &&
      typeof item.documentId === "string" &&
      typeof item.title === "string",
  );
}

export function ChatThread({
  messages,
  pending,
  streamingText,
  title,
  subjectLabel,
  ocrNotice,
  toolStatus,
}: ChatThreadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Ref for the effect (no re-subscribe per scroll tick), state for the button.
  const nearBottomRef = useRef(true);
  const [nearBottom, setNearBottom] = useState(true);
  const reduceMotion = useReducedMotion() ?? false;
  const streaming = pending && streamingText !== null;

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const near = isNearBottom({
      scrollHeight: el.scrollHeight,
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
    });
    nearBottomRef.current = near;
    setNearBottom((previous) => (previous === near ? previous : near));
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: resolveScrollBehavior({ streaming: false, reduceMotion }),
    });
    nearBottomRef.current = true;
    setNearBottom(true);
  }, [reduceMotion]);

  useEffect(() => {
    // Keep the reader's position: only follow when they were already at the end.
    if (!nearBottomRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: resolveScrollBehavior({ streaming, reduceMotion }),
    });
  }, [messages, pending, streamingText, streaming, reduceMotion]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-border/70 bg-surface/70 px-4 py-3 backdrop-blur-sm sm:px-6">
        <p className="text-xs font-semibold text-primary-deep">{subjectLabel}</p>
        <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-xl">
          {title}
        </h1>
      </div>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-5 sm:px-6"
      >
        <ul className="mx-auto flex max-w-3xl flex-col gap-4">
          {messages.map((message) => {
            if (message.role === "system") return null;
            const isUser = message.role === "user";
            return (
              <li
                key={message.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[min(100%,36rem)] rounded-2xl px-4 py-3 text-sm leading-7 sm:text-[0.95rem] ${
                    isUser
                      ? "rounded-ee-md bg-primary-strong text-on-primary shadow-[0_10px_28px_rgba(13,148,136,0.28)]"
                      : "rounded-es-md border border-border/80 bg-surface text-foreground shadow-[0_8px_24px_rgba(5,47,46,0.06)]"
                  }`}
                >
                  {!isUser ? (
                    <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary-deep">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      معلم هوشمند
                    </div>
                  ) : null}
                  {message.attachments?.map((attachment) =>
                    attachment.signedUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={attachment.id}
                        src={attachment.signedUrl}
                        alt="عکس تکلیف"
                        className="mb-2 max-h-56 w-full rounded-xl object-contain"
                      />
                    ) : null,
                  )}
                  {message.content ? (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  ) : null}
                  {!isUser ? <CitationList citations={citationsOf(message)} /> : null}
                </div>
              </li>
            );
          })}

          {ocrNotice ? (
            <li className="flex justify-start">
              <p className="text-xs text-muted-fg">{ocrNotice}</p>
            </li>
          ) : null}

          {pending && toolStatus ? (
            <li className="flex justify-start" role="status" aria-live="polite">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-deep">
                <BookOpen className="h-3.5 w-3.5" aria-hidden />
                {TOOL_LABEL[toolStatus.name] ?? "دریافت اطلاعات"}
                {toolStatus.status === "done" ? " — تکمیل شد" : "…"}
              </p>
            </li>
          ) : null}

          {pending && streamingText ? (
            <li className="flex justify-start">
              <div className="max-w-[min(100%,36rem)] rounded-2xl rounded-es-md border border-border/80 bg-surface px-4 py-3 text-sm leading-7 shadow-[0_8px_24px_rgba(5,47,46,0.06)]">
                <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary-deep">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  معلم هوشمند
                </div>
                <p className="whitespace-pre-wrap">{streamingText}</p>
              </div>
            </li>
          ) : null}

          {pending && !streamingText ? (
            <li className="flex justify-start">
              <div
                className="rounded-2xl rounded-es-md border border-border/80 bg-surface px-4 py-3 shadow-[0_8px_24px_rgba(5,47,46,0.06)]"
                role="status"
                aria-label="در حال نوشتن پاسخ"
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                </div>
              </div>
            </li>
          ) : null}
        </ul>
        {!nearBottom ? (
          <div className="pointer-events-none sticky bottom-0 flex justify-center pt-2">
            <button
              type="button"
              onClick={scrollToBottom}
              className="pointer-events-auto inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-border/80 bg-surface px-4 text-xs font-bold text-primary-deep shadow-[0_8px_24px_rgba(5,47,46,0.18)] transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowDown className="h-4 w-4" aria-hidden />
              رفتن به آخرین پیام
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CitationList({ citations }: { citations: ChatCitation[] }) {
  if (citations.length === 0) return null;
  return (
    <details className="mt-3 rounded-xl border border-border/70 bg-surface/60 px-3 py-2 text-xs">
      <summary className="cursor-pointer font-bold text-primary-deep">
        منابع ({toFaDigits(citations.length)})
      </summary>
      <ul className="mt-2 space-y-1">
        {citations.map((citation) => (
          <li key={`${citation.documentId}-${citation.page ?? "-"}`}>
            {citation.title}
            {citation.page ? `، ص. ${toFaDigits(citation.page)}` : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}
