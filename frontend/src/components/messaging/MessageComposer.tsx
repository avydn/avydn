"use client";

import { useState } from "react";
import { Send } from "lucide-react";

export function MessageComposer({
  onSend,
  disabled,
}: {
  onSend: (content: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState("");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const content = value.trim();
        if (!content || disabled) return;
        onSend(content);
        setValue("");
      }}
      className="flex items-end gap-2 border-t border-border/70 p-3"
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        rows={2}
        maxLength={2000}
        placeholder="پیام خود را بنویسید…"
        aria-label="متن پیام"
        className="field-control min-h-11 flex-1 resize-none"
      />
      <button
        type="submit"
        disabled={disabled || value.trim().length === 0}
        aria-label="ارسال پیام"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary disabled:opacity-50"
      >
        <Send className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}
