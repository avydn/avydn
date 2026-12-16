"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Everything inside a layered surface that can receive keyboard focus. */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Index the focus trap lands on for a Tab press: wrap around at both ends,
 * enter at the first/last element when focus is currently outside the
 * surface, and stay put (-1) when nothing is focusable. Pure so the trap
 * rule is unit-testable without a DOM (see focus-trap.test.ts).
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

export function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => element.tabIndex >= 0 && element.offsetParent !== null);
}

export type TrapStack<T> = {
  push: (id: T) => void;
  remove: (id: T) => void;
  isTop: (id: T) => boolean;
  size: () => number;
};

/**
 * Bookkeeping for nested layered surfaces (a menu inside a drawer): only the
 * most recently opened trap may react to Escape/Tab, so the child closes
 * without the parent closing too. Pure factory so the rule is testable.
 */
export function createTrapStack<T>(): TrapStack<T> {
  const stack: T[] = [];
  return {
    push(id) {
      stack.push(id);
    },
    remove(id) {
      const index = stack.lastIndexOf(id);
      if (index !== -1) stack.splice(index, 1);
    },
    isTop(id) {
      return stack.length > 0 && stack[stack.length - 1] === id;
    },
    size() {
      return stack.length;
    },
  };
}

/** One stack for every trap mounted in the document. */
const activeTraps = createTrapStack<symbol>();

export type FocusTrapOptions = {
  /** The trap is inert while false (e.g. a drawer that stays mounted during
   * its exit animation). Default true. */
  active?: boolean;
  /** Called on Escape; the event is prevented first. Without it Escape is
   * ignored. */
  onEscape?: () => void;
  /** Element focused on activation. When omitted the first focusable child
   * is used, falling back to the container (give it `tabIndex={-1}`). When
   * provided but disabled, the container is focused instead. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Overrides the element recorded as the opener for focus return. */
  openerRef?: RefObject<HTMLElement | null>;
  /** Lock `document.body` scrolling while active. Default true. */
  lockScroll?: boolean;
  /** Return focus to the opener when the trap deactivates. Default true. */
  returnFocus?: boolean;
};

/**
 * Shared focus-management primitive for dialogs, drawers and popovers
 * (#39). While active it:
 * - moves focus inside (initial element or container),
 * - keeps Tab/Shift+Tab cycling inside the container,
 * - routes Escape to `onEscape` (only for the topmost trap),
 * - locks body scroll,
 * - returns focus to the opener on deactivation unless the user has since
 *   focused something outside the surface.
 */
export function useFocusTrap<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    active = true,
    onEscape,
    initialFocusRef,
    openerRef,
    lockScroll = true,
    returnFocus = true,
  }: FocusTrapOptions = {},
): void {
  // Latest Escape handler without re-running the open-lifetime effect (a
  // re-render mid-open must never steal focus back into the surface).
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const doc = container.ownerDocument;
    const trapId = Symbol("focus-trap");
    activeTraps.push(trapId);

    const opener =
      openerRef?.current ??
      (doc.activeElement instanceof HTMLElement ? doc.activeElement : null);
    const previousOverflow = doc.body.style.overflow;
    if (lockScroll) doc.body.style.overflow = "hidden";

    const preferred = initialFocusRef?.current;
    const initialTarget = initialFocusRef
      ? preferred && !preferred.matches(":disabled")
        ? preferred
        : container
      : (focusableElements(container)[0] ?? container);
    initialTarget.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!activeTraps.isTop(trapId)) return;
      if (event.key === "Escape") {
        const escape = onEscapeRef.current;
        if (!escape) return;
        event.preventDefault();
        escape();
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = focusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const currentIndex = focusables.indexOf(
        doc.activeElement as HTMLElement,
      );
      const atBoundary =
        currentIndex === -1 ||
        (event.shiftKey && currentIndex === 0) ||
        (!event.shiftKey && currentIndex === focusables.length - 1);
      if (!atBoundary) return;
      event.preventDefault();
      const nextIndex = nextFocusableIndex(
        focusables.length,
        currentIndex,
        event.shiftKey,
      );
      focusables[nextIndex]?.focus();
    };

    doc.addEventListener("keydown", onKeyDown, true);
    return () => {
      doc.removeEventListener("keydown", onKeyDown, true);
      activeTraps.remove(trapId);
      if (lockScroll) doc.body.style.overflow = previousOverflow;
      if (!returnFocus || !opener?.isConnected) return;
      const current = doc.activeElement;
      // Only restore when focus would otherwise be lost (inside the closing
      // surface or on body); never steal it from an element the user moved to.
      if (!current || current === doc.body || container.contains(current)) {
        opener.focus();
      }
    };
  }, [
    active,
    containerRef,
    initialFocusRef,
    lockScroll,
    openerRef,
    returnFocus,
  ]);
}
