import { fetchMyChildren } from "@/lib/api/profile";
import { AuthError, type User } from "@/lib/auth/types";

export const CHILDREN_LOAD_FALLBACK_MESSAGE =
  "دریافت لیست فرزندان ناموفق بود. دوباره تلاش کنید.";

export type ChildrenLoad =
  | { status: "ready"; children: User[] }
  | { status: "error"; message: string };

/** The API layer already wraps failures in a Persian AuthError message. */
export function childrenLoadErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  return CHILDREN_LOAD_FALLBACK_MESSAGE;
}

/**
 * Loads the parent's linked children (#248) and keeps the failure as data so
 * every workspace can render the error instead of an empty "no child" state.
 */
export async function loadMyChildren(): Promise<ChildrenLoad> {
  try {
    return { status: "ready", children: await fetchMyChildren() };
  } catch (error) {
    return { status: "error", message: childrenLoadErrorMessage(error) };
  }
}

/**
 * Whether the children gate should replace the workspace content. A stored
 * error always wins; the empty state is only valid after a successful load
 * that returned no children.
 */
export function childrenFallbackVisible({
  error,
  ready,
  count,
}: {
  error: string | null;
  ready: boolean;
  count: number;
}): boolean {
  if (error !== null) return true;
  return ready && count === 0;
}
