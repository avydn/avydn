import {
  isFreeQuota,
  type ChatErrorCode,
  type DailyUsage,
} from "./types";

/** Which quota notice the chat banner should render, if any. */
export type QuotaBannerKind =
  | "expired"
  | "expiringSoon"
  | "dailyLimitFree"
  | "dailyLimitPaid";

export type QuotaBannerState = {
  quota: QuotaBannerKind | null;
  showError: boolean;
};

/**
 * Decides the chat banner pieces independently (#127, #193): a quota notice
 * and a failed-turn error can be active at the same time, so neither may hide
 * the other -- the error is rendered first and the quota notice below it.
 * Priority inside the quota notice mirrors the old early returns
 * (expired > expiring soon > daily limit).
 */
export function resolveQuotaBannerState({
  usage,
  error,
  errorCode,
}: {
  usage: DailyUsage | null;
  error: string | null;
  errorCode: ChatErrorCode | null;
}): QuotaBannerState {
  const limitReached = Boolean(usage && usage.used >= usage.limit);
  const dailyLimit = errorCode === "DAILY_LIMIT" || limitReached;

  let quota: QuotaBannerKind | null = null;
  if (usage?.status === "expired") {
    quota = "expired";
  } else if (usage?.expiringSoon) {
    quota = "expiringSoon";
  } else if (dailyLimit) {
    quota = isFreeQuota(usage) ? "dailyLimitFree" : "dailyLimitPaid";
  }

  // A DAILY_LIMIT error is replaced by the quota notice (#193); every other
  // turn error stays visible next to it.
  return { quota, showError: Boolean(error) && errorCode !== "DAILY_LIMIT" };
}
