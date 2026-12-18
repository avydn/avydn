"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronUp, RotateCcw, X } from "lucide-react";
import { useFocusTrap } from "@/lib/a11y/focus-trap";
import {
  DEFAULT_DASHBOARD_PREFS,
  WIDGET_LABELS,
  normalizePrefs,
  type DashboardPrefs,
  type DashboardWidgetPref,
} from "@/lib/desktop/types";

type CustomizeDrawerProps = {
  open: boolean;
  prefs: DashboardPrefs;
  onClose: () => void;
  onSave: (widgets: DashboardWidgetPref[]) => void | Promise<void>;
  saving?: boolean;
  error?: string | null;
};

/**
 * Visibility + ordering editor for the home desktop. Drag-and-drop is
 * intentionally not required in the MVP; up/down buttons are keyboard-safe.
 */
export function CustomizeDrawer({
  open,
  prefs,
  onClose,
  onSave,
  saving = false,
  error = null,
}: CustomizeDrawerProps) {
  const reduce = useReducedMotion();
  const drawerRef = useRef<HTMLElement>(null);
  // Mount with a fresh `key` whenever the drawer opens so the draft starts
  // from the latest server preferences without a setState-in-effect sync.
  const [draft, setDraft] = useState<DashboardWidgetPref[]>(
    () => normalizePrefs(prefs).widgets,
  );

  useFocusTrap(drawerRef, { active: open, onEscape: onClose });

  function toggle(id: DashboardWidgetPref["id"]) {
    setDraft((current) =>
      current.map((widget) =>
        widget.id === id ? { ...widget, visible: !widget.visible } : widget,
      ),
    );
  }

  function move(index: number, direction: -1 | 1) {
    setDraft((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((widget, order) => ({ ...widget, order }));
    });
  }

  function reset() {
    setDraft(
      DEFAULT_DASHBOARD_PREFS.widgets.map((widget) => ({ ...widget })),
    );
  }

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            type="button"
            aria-label="بستن شخصی‌سازی"
            className="fixed inset-0 z-40 bg-night/40 backdrop-blur-[3px]"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="customize-title"
            tabIndex={-1}
            className="fixed inset-y-0 start-0 z-50 flex w-[min(100%,24rem)] flex-col border-e border-border/70 bg-surface shadow-[var(--shadow-lift)] outline-none"
            initial={reduce ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduce ? undefined : { x: "100%" }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="flex items-center justify-between border-b border-border/70 px-4 py-3">
              <h2 id="customize-title" className="text-sm font-extrabold">
                شخصی‌سازی خانه
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl text-muted-fg transition hover:bg-soft/60 hover:text-foreground"
                aria-label="بستن"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
              <p className="mb-3 text-xs leading-5 text-muted-fg">
                ویجت‌های دلخواه را نمایش دهید و ترتیبشان را تغییر دهید.
              </p>
              <ul className="space-y-2">
                {draft.map((widget, index) => (
                  <li
                    key={widget.id}
                    className="flex items-center gap-2 rounded-xl border border-border/70 bg-soft/20 p-2"
                  >
                    <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={widget.visible}
                        onChange={() => toggle(widget.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span className="truncate text-sm font-bold">
                        {WIDGET_LABELS[widget.id]}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label={`بالا بردن ${WIDGET_LABELS[widget.id]}`}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-muted-fg transition hover:bg-soft/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronUp className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === draft.length - 1}
                      aria-label={`پایین بردن ${WIDGET_LABELS[widget.id]}`}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-muted-fg transition hover:bg-soft/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronDown className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="space-y-2 border-t border-border/70 px-4 py-3">
              {error ? (
                <p role="alert" className="text-xs font-bold text-danger">
                  {error}
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onSave(draft)}
                  disabled={saving}
                  className="btn-primary btn-compact flex-1 disabled:opacity-60"
                >
                  {saving ? "در حال ذخیره…" : "ذخیره"}
                </button>
                <button
                  type="button"
                  onClick={reset}
                  disabled={saving}
                  className="btn-secondary btn-compact inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  پیش‌فرض
                </button>
              </div>
            </footer>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
