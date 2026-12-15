import type { OcrStatus, OcrStatusView } from "./types";

/** Persian labels for async OCR job statuses (#7). */
export const OCR_STATUS_LABELS: Record<OcrStatus, string> = {
  pending: "عکس در صف خواندن متن است…",
  processing: "در حال خواندن متن عکس…",
  ok: "متن عکس خوانده شد.",
  failed: "متن عکس خوانده نشد. اگر می‌توانی صورت مسئله را بنویس؛ گفتگو ادامه دارد.",
};

export function ocrStatusLabel(status: OcrStatus): string {
  return OCR_STATUS_LABELS[status];
}

export type PollOcrStatusOptions = {
  maxAttempts?: number;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Aborts polling promptly (unmount / thread change / superseded poll). */
  signal?: AbortSignal;
};

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

/**
 * Polls the OCR status endpoint until the job settles (ok/failed), the
 * attempt budget runs out, a fetch fails, or `signal` aborts — in every
 * case the last seen status (or null) is returned so the chat can
 * continue either way. Intended for background (non-blocking) use.
 */
export async function pollOcrStatus(
  fetchStatus: () => Promise<OcrStatusView>,
  options: PollOcrStatusOptions = {},
): Promise<OcrStatusView | null> {
  const maxAttempts = options.maxAttempts ?? 45;
  const delayMs = options.delayMs ?? 1000;
  const sleep = options.sleep ?? defaultSleep;
  const { signal } = options;
  let last: OcrStatusView | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (signal?.aborted) return last;
    try {
      last = await fetchStatus();
    } catch {
      return last;
    }
    if (signal?.aborted) return last;
    if (last.status === "ok" || last.status === "failed") return last;
    if (attempt < maxAttempts - 1) await sleep(delayMs);
  }
  return last;
}
