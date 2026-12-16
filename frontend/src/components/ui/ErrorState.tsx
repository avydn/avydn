"use client";

import { FormError } from "@/components/auth/FormFields";

type ErrorStateProps = {
  message: string;
  /** Re-runs the failed load/action; omit when there is no safe retry. */
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
};

/**
 * Inline error with an explicit next action (#42): the message keeps the
 * specific backend text and the retry button re-invokes the caller's loader
 * using the existing loading state (no automatic retry/backoff).
 */
export function ErrorState({
  message,
  onRetry,
  retryLabel = "تلاش دوباره",
  className = "",
}: ErrorStateProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <FormError message={message} />
      {onRetry ? (
        <button type="button" className="btn-secondary btn-compact" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
