/**
 * Pure decision for which student the reports page should load.
 *
 * The backend only serves a parent a report card for a linked child, so a
 * parent must never fall back to their own id: while children are loading the
 * selection stays `null` (the report request is deferred), then defaults to
 * the first child. An explicit select choice always wins.
 * Other roles keep the previous behavior and use their own id.
 */
export type StudentSelectionInput = {
  /** Role of the signed-in user, if known yet. */
  role: string | undefined;
  /** Id of the signed-in user, if known yet. */
  userId: string | null | undefined;
  /** Ids of the parent's usable children, in display order. */
  childIds: readonly string[];
  /** True once the children list has been fetched (successfully or not). */
  childrenResolved: boolean;
  /** Explicit choice from the child select, if the user made one. */
  current: string | null;
};

export function resolveReportStudentId({
  role,
  userId,
  childIds,
  childrenResolved,
  current,
}: StudentSelectionInput): string | null {
  if (role === "parent") {
    if (current && childIds.includes(current)) return current;
    if (!childrenResolved) return null;
    return childIds[0] ?? null;
  }
  return current ?? userId ?? null;
}
