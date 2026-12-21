import { AuthError, type User } from "@/lib/auth/types";
import { ExamError } from "./types";

/** One option of the parent's child selector. */
export type ChildOption = {
  /** Child user id, sent to the API as `studentId`. */
  value: string;
  /** Human-readable name shown to the parent -- never the raw id. */
  label: string;
};

/**
 * Label shown for a linked child (#197): the profile name, falling back to
 * the account email when the student has not filled a name yet. The raw UUID
 * is never shown -- a parent with several children cannot tell them apart.
 */
export function childOptionLabel(
  child: Pick<User, "email" | "profile">,
): string {
  return child.profile.fullName || child.email;
}

export type ChildPickerModel = {
  /**
   * True when the parent has no linked child: render the empty state (with the
   * profile link) instead of a selector, and send no student analytics request.
   */
  isEmpty: boolean;
  options: ChildOption[];
};

/** Options for the parent's child selector, in the order the API returned them. */
export function childPickerModel(children: readonly User[]): ChildPickerModel {
  return {
    isEmpty: children.length === 0,
    options: children.map((child) => ({
      value: child.id,
      label: childOptionLabel(child),
    })),
  };
}

/** Persian message for a failed children load, keeping the backend text when known. */
export function childLoadErrorMessage(err: unknown): string {
  if (err instanceof AuthError || err instanceof ExamError) return err.message;
  return "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.";
}

export type ChildLoadHandlers = {
  onChildren: (children: User[]) => void;
  onError: (message: string) => void;
  /** Drops the result once the effect that started the load has been cleaned up. */
  isCancelled?: () => boolean;
};

/**
 * Loads the parent's linked children without leaking a rejection (#253): a
 * failed request is reported through `onError` and the returned promise still
 * resolves, so a fire-and-forget caller cannot trigger an unhandled rejection.
 * Late results from a cancelled effect are dropped.
 */
export async function loadChildren(
  fetcher: () => Promise<User[]>,
  { onChildren, onError, isCancelled = () => false }: ChildLoadHandlers,
): Promise<void> {
  let children: User[];
  try {
    children = await fetcher();
  } catch (err) {
    if (!isCancelled()) onError(childLoadErrorMessage(err));
    return;
  }
  if (!isCancelled()) onChildren(children);
}
