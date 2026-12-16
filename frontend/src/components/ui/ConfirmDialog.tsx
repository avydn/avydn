"use client";

import { useEffect, useId, useRef } from "react";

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

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), ' +
  'select:not([disabled]), textarea:not([disabled]), ' +
  '[tabindex]:not([tabindex="-1"])';

/**
 * Index the focus trap lands on for a Tab press: wrap around at both ends,
 * enter at the first/last element when focus is currently outside the
 * dialog, and stay put (-1) when nothing is focusable. Pure so the trap
 * rule is unit-testable without a DOM (see ConfirmDialog.test.tsx).
 */
export function nextFocusableIndex(
  length: number,
  currentIndex: number,
  backwards: boolean,
): number {
  if (length <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= length) {
    return backwards ? length - 1 : 0;
  }
  return backwards
    ? (currentIndex - 1 + length) % length
    : (currentIndex + 1) % length;
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => element.offsetParent !== null);
}

/**
 * Shared confirmation dialog for destructive / consequential actions
 * (#37). Owns the whole accessibility contract so callers only supply
 * copy and handlers:
 * - initial focus on the cancel button (the safe default),
 * - Tab cycles inside the dialog, Escape cancels without side effects,
 * - body scroll is locked while open,
 * - focus returns to the element that opened the dialog on close.
 * The parent decides when to close (usually after its request settles);
 * this component never closes itself on confirm.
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
  // Latest callbacks for the open-lifetime keyboard effect, kept in a ref
  // so re-renders (e.g. `busy` flipping mid-request) never re-capture the
  // opener or steal focus back into the dialog.
  const callbacksRef = useRef({ onCancel, busy });
  const rawId = useId().replace(/:/g, "");
  const titleId = `confirm-title-${rawId}`;
  const descriptionId = `confirm-description-${rawId}`;

  useEffect(() => {
    callbacksRef.current = { onCancel, busy };
  });

  useEffect(() => {
    if (!open) return;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const initialTarget =
      cancelRef.current && !cancelRef.current.disabled
        ? cancelRef.current
        : dialogRef.current;
    initialTarget?.focus();

    function onKeyDown(event: KeyboardEvent) {
      const { onCancel: latestOnCancel, busy: latestBusy } =
        callbacksRef.current;
      if (event.key === "Escape") {
        if (latestBusy) return;
        event.preventDefault();
        latestOnCancel();
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusables = focusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const currentIndex = focusables.indexOf(
        document.activeElement as HTMLElement,
      );
      const atBoundary =
        currentIndex === -1 ||
        (event.shiftKey && currentIndex === 0) ||
        (!event.shiftKey && currentIndex === focusables.length - 1);
      if (atBoundary) {
        event.preventDefault();
        const nextIndex = nextFocusableIndex(
          focusables.length,
          currentIndex,
          event.shiftKey,
        );
        focusables[nextIndex]?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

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
