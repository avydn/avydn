"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ImagePlus, SendHorizontal, X } from "lucide-react";
import {
  releasePreviewUrl,
  replacePreviewUrl,
} from "@/lib/chat/composer-preview";

export type ChatComposerPayload = {
  content: string;
  file: File | null;
};

type ChatComposerProps = {
  disabled?: boolean;
  pending?: boolean;
  placeholder?: string;
  initialValue?: string;
  onSend: (payload: ChatComposerPayload) => Promise<void> | void;
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/jpg"];

export function ChatComposer({
  disabled,
  pending,
  placeholder = "سوال درسی‌ات را بنویس…",
  initialValue = "",
  onSend,
}: ChatComposerProps) {
  const [value, setValue] = useState(initialValue);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);

  // Revoke whatever preview is still owned when the composer unmounts (#252);
  // the ref is cleared by every earlier revoke, so this never double revokes.
  useEffect(() => () => releasePreviewUrl(previewRef), []);

  function revokePreview() {
    releasePreviewUrl(previewRef);
    setPreview(null);
  }

  async function submit() {
    const content = value.trim();
    if ((!content && !file) || disabled || pending) return;
    setValue("");
    const selected = file;
    setFile(null);
    revokePreview();
    await onSend({ content, file: selected });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    event.target.value = "";
    setFileError(null);
    if (!next) return;
    if (next.size > MAX_FILE_BYTES) {
      setFileError("حجم عکس باید حداکثر ۵ مگابایت باشد.");
      return;
    }
    if (next.type && !ALLOWED_TYPES.includes(next.type)) {
      setFileError("فقط عکس jpeg، png یا webp پذیرفته می‌شود.");
      return;
    }
    setFile(next);
    const nextPreview = URL.createObjectURL(next);
    replacePreviewUrl(previewRef, nextPreview);
    setPreview(nextPreview);
  }

  const canSend = Boolean(value.trim() || file);

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-border/70 bg-surface/90 px-4 py-3 backdrop-blur-md sm:px-6"
    >
      <div className="mx-auto max-w-3xl">
        {preview ? (
          <div className="mb-2 inline-flex items-start gap-2 rounded-2xl border border-border bg-soft/40 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="پیش‌نمایش عکس تکلیف"
              className="h-16 w-16 rounded-xl object-cover"
            />
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-fg hover:bg-surface"
              onClick={() => {
                setFile(null);
                revokePreview();
              }}
              aria-label="حذف عکس"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}
        {fileError ? (
          <p className="mb-2 text-xs text-danger">{fileError}</p>
        ) : null}
        <div className="flex items-end gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFile}
          />
          <button
            type="button"
            disabled={disabled || pending}
            onClick={() => inputRef.current?.click()}
            className="btn-secondary min-h-12 min-w-12 shrink-0 px-0 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="پیوست عکس تکلیف"
          >
            <ImagePlus className="h-4 w-4" aria-hidden />
          </button>
          <label className="sr-only" htmlFor="chat-input">
            پیام
          </label>
          <textarea
            id="chat-input"
            rows={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled || pending}
            placeholder={placeholder}
            className="field-control max-h-36 min-h-12 flex-1 resize-none rounded-2xl px-4 py-3 leading-6"
          />
          <button
            type="submit"
            disabled={disabled || pending || !canSend}
            className="btn-primary min-h-12 min-w-12 shrink-0 px-0 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="ارسال"
          >
            <SendHorizontal className="h-4 w-4 -scale-x-100" aria-hidden />
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted-fg">
          عکس تکلیف jpeg/png/webp تا ۵ مگابایت ·{" "}
          <span className="sm:hidden">دکمه ارسال را بزنید</span>
          <span className="hidden sm:inline">
            Enter برای ارسال · Shift+Enter برای خط جدید
          </span>
        </p>
      </div>
    </form>
  );
}
