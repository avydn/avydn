"use client";

import { BookOpenCheck, Sparkles } from "lucide-react";
import { SUBJECTS, type SubjectId } from "@/lib/auth/types";
import { getSuggestedPrompts } from "@/lib/chat/types";
import { ChatComposer, type ChatComposerPayload } from "./ChatComposer";

type NewChatPanelProps = {
  subject: SubjectId;
  subjects?: SubjectId[];
  onSubjectChange: (subject: SubjectId) => void;
  pending: boolean;
  disabled?: boolean;
  draftPrompt?: string;
  onStart: (payload: ChatComposerPayload) => Promise<void> | void;
};

export function NewChatPanel({
  subject,
  subjects,
  onSubjectChange,
  pending,
  disabled,
  draftPrompt,
  onStart,
}: NewChatPanelProps) {
  const prompts = getSuggestedPrompts(subject);
  const subjectOptions =
    subjects && subjects.length > 0
      ? SUBJECTS.filter((item) => subjects.includes(item.id))
      : SUBJECTS;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-deep text-on-primary shadow-[0_12px_32px_rgba(13,148,136,0.35)]">
            <Sparkles className="h-6 w-6" aria-hidden />
          </span>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            معلم هوشمند Novis
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted-fg sm:text-base">
            سوال درسی‌ات را برای پایه‌های اول تا دوازدهم بپرس. پاسخ‌ها سقراطی‌اند: راهنمایی مرحله‌ای
            مطابق کتاب درسی، نه جواب آماده.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-2xl">
          <p className="mb-3 flex items-center gap-2 text-sm font-bold">
            <BookOpenCheck className="h-4 w-4 text-primary-deep" aria-hidden />
            انتخاب درس
          </p>
          <div className="flex flex-wrap gap-2">
            {subjectOptions.map((item) => {
              const active = item.id === subject;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSubjectChange(item.id)}
                  className={`min-h-10 rounded-xl px-3.5 text-sm font-semibold transition ${
                    active
                      ? "bg-primary-strong text-on-primary shadow-[0_8px_20px_rgba(13,148,136,0.3)]"
                      : "border border-border bg-surface text-foreground hover:border-primary/40"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <p className="mt-8 mb-3 text-sm font-bold text-muted-fg">پیشنهاد شروع</p>
          <ul className="grid gap-2 sm:grid-cols-1">
            {prompts.map((prompt) => (
              <li key={prompt}>
                <button
                  type="button"
                  disabled={disabled || pending}
                  onClick={() => void onStart({ content: prompt, file: null })}
                  className="w-full rounded-2xl border border-border/80 bg-surface/90 px-4 py-3 text-start text-sm leading-7 transition hover:border-primary/40 hover:bg-soft/40 disabled:opacity-50"
                >
                  {prompt}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <ChatComposer
        pending={pending}
        disabled={disabled}
        placeholder="یا سوال خودت را بنویس…"
        initialValue={draftPrompt}
        onSend={onStart}
      />
    </div>
  );
}
