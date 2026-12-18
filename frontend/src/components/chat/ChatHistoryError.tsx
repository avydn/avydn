type ChatHistoryErrorProps = {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
};

/**
 * Compact conversation-list/search failure with a manual retry (#183).
 *
 * The `alert` role sits on the message only: a wrapper with `role="alert"`
 * folds the interactive retry button into one assertive announcement.
 */
export function ChatHistoryError({
  message,
  onRetry,
  retryLabel = "تلاش دوباره",
  className = "",
}: ChatHistoryErrorProps) {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-deep ${className}`}
    >
      <span role="alert" className="min-w-0 flex-1">
        {message}
      </span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="btn-secondary btn-compact"
        >
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
