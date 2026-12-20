"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { RecoveryActions } from "@/components/app/RecoveryActions";

type ErrorPageProps = {
  /** The thrown value; may not be an Error when thrown from a Client Component. */
  error: unknown;
  /**
   * Re-fetches and re-renders the failed segment. Next 16.5 prefers `retry()`
   * over `reset()` (which clears state without re-fetching) for recovery.
   */
  retry: () => void;
};

/**
 * Root error boundary UI (#43): Persian fallback with an explicit retry and a
 * way out. The raw `error.message` is never shown to the user. Links stay
 * public for guests (#211): `/home` is behind `AuthGuard requireAuth`.
 */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    // Error reporting to observability is a separate issue; keep the console
    // trace only, never the message in the UI.
    console.error(error);
  }, [error]);

  return (
    <div className="mesh-light flex min-h-full flex-1 flex-col items-center justify-center px-3 py-16 text-center sm:px-4">
      <div className="w-full max-w-md rounded-[1.75rem] border border-border/80 bg-surface/90 p-6 shadow-[var(--shadow-lift)] backdrop-blur-sm sm:p-8">
        <span
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-danger"
          aria-hidden
        >
          <AlertTriangle className="h-6 w-6" />
        </span>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground">
          مشکلی پیش آمد
        </h1>
        <p className="mt-2 text-sm leading-7 text-muted-fg sm:text-base">
          در نمایش این صفحه خطایی رخ داد. می‌توانید دوباره تلاش کنید یا به خانه برگردید.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          <button type="button" onClick={retry} className="btn-secondary">
            <RefreshCw className="h-4 w-4" aria-hidden />
            تلاش دوباره
          </button>
          <RecoveryActions />
        </div>
      </div>
    </div>
  );
}
