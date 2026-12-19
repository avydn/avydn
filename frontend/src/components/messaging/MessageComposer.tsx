"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { draftAfterSend, runMessageSend } from "@/lib/messaging/send-flow";

export function MessageComposer({
  onSend,
  disabled,
  placeholder = "پیام خود را بنویسید…",
}: {
  onSend: (content: string) => Promise<boolean>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const sendingRef = useRef(false);

  async function submit() {
    const content = value.trim();
    if (!content || disabled) return;
    const sent = await runMessageSend({
      sendingRef,
      send: () => onSend(content),
      onStart: () => setPending(true),
      onSettled: () => setPending(false),
    });
    if (sent === true) {
      setValue((current) => draftAfterSend(current, true));
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      aria-busy={pending}
      className="flex items-end gap-2 border-t border-border/70 p-3"
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={pending || disabled}
        rows={2}
        maxLength={2000}
        placeholder={placeholder}
        aria-label="متن پیام"
        className="field-control min-h-11 flex-1 resize-none"
      />
      <button
        type="submit"
        disabled={disabled || pending || value.trim().length === 0}
        aria-label={pending ? "در حال ارسال پیام" : "ارسال پیام"}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary disabled:opacity-50"
      >
        <Send className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}
