import type { User } from "@/lib/auth/types";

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
