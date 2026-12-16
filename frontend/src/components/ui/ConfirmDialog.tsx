"use client";

import { useId, useRef } from "react";
import { useFocusTrap } from "@/lib/a11y/focus-trap";

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  /** Full consequence text, including the item name and, for destructive
   * actions, that the action cannot be undone. */
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  /** While the confirmed request runs, both buttons are disabled and
   * Escape/backdrop dismissal is ignored. */
  busy?: boolean;
  /** `danger` (default) for irreversible actions, `primary` for
   * consequential-but-not-destructive confirmations. */
  tone?: "danger" | "primary";
};

/**
 * Shared confirmation dialog for destructive / consequential actions
 * (#37). Owns the whole accessibility contract so callers only supply
 * copy and handlers:
 * - initial focus on the cancel button (the safe default),
 * - Tab cycles inside the dialog, Escape cancels without side effects,
 * - body scroll is locked while open,
 * - focus returns to the element that opened the dialog on close.
 * The parent decides when to close (usually after its request settles);
 * this component never closes itself on confirm. The focus/scroll contract
 * comes from the shared `useFocusTrap` primitive (`lib/a11y/focus-trap.ts`,
 * #39).
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "انصراف",
  onConfirm,
  onCancel,
  busy = false,
  tone = "danger",
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const rawId = useId().replace(/:/g, "");
  const titleId = `confirm-title-${rawId}`;
  const descriptionId = `confirm-description-${rawId}`;

  // Shared trap (#39): initial focus on cancel (safe default), Tab cycles
  // inside, Escape cancels unless a confirmed request is running, body
  // scroll locked, opener refocused on close.
  useFocusTrap(dialogRef, {
    active: open,
    initialFocusRef: cancelRef,
    onEscape: () => {
      if (!busy) onCancel();
    },
  });

  if (!open) return null;

  function handleCancel() {
    if (!busy) onCancel();
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-night/40 backdrop-blur-[3px]"
        onClick={handleCancel}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="relative w-full max-w-md rounded-3xl border border-border/70 bg-surface p-5 shadow-[var(--shadow-lift)] outline-none"
      >
        <h2 id={titleId} className="text-base font-extrabold">
          {title}
        </h2>
        <p
          id={descriptionId}
          className="mt-2 text-sm leading-7 text-muted-fg"
        >
          {description}
        </p>
        <div className="mt-5 flex items-center gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={handleCancel}
            disabled={busy}
            className="btn-secondary btn-compact disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy}
            className={`${
              tone === "danger" ? "btn-danger" : "btn-primary"
            } btn-compact disabled:opacity-60`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
