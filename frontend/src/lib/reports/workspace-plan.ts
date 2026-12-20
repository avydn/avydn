import { getRankEstimate, getReportCard } from "@/lib/api/reports";
import { resolveReportStudentId, type StudentSelectionInput } from "./student-selection";
import type { RankEstimate, ReportCard } from "./types";

export type ReportsWorkspacePlan = {
  /** Id the report request must use, or null when no request may be sent. */
  requestStudentId: string | null;
  /** True while a parent's children list is still being fetched. */
  loadingChildren: boolean;
  /** Explicit empty state for a parent whose children list resolved empty. */
  emptyState: "none" | "no-children";
};

/**
 * Single decision for the reports workspace (#204): the selector value, the
 * report request id and the empty state all come from here, so they can never
 * disagree. A parent only ever gets an id from their children list.
 */
export function planReportsWorkspace(
  input: StudentSelectionInput,
): ReportsWorkspacePlan {
  const loadingChildren = input.role === "parent" && !input.childrenResolved;
  const emptyState =
    input.role === "parent" &&
    input.childrenResolved &&
    input.childIds.length === 0
      ? "no-children"
      : "none";

  return {
    requestStudentId: resolveReportStudentId(input),
    loadingChildren,
    emptyState,
  };
}

export type ReportLoader = {
  getReportCard: typeof getReportCard;
  getRankEstimate: typeof getRankEstimate;
};

const defaultLoader: ReportLoader = { getReportCard, getRankEstimate };

/**
 * Loads the report bundle for the id chosen by {@link planReportsWorkspace}.
 * The API is only called for a non-null id; parents never need the rank
 * estimate and a failing estimate never hides a report card.
 */
export async function loadReportForStudent(
  studentId: string | null,
  period: { from?: string; to?: string },
  role: string | undefined,
  loader: ReportLoader = defaultLoader,
): Promise<{ card: ReportCard; estimate: RankEstimate | null } | null> {
  if (!studentId) return null;

  const [card, estimate] = await Promise.all([
    loader.getReportCard(studentId, period),
    role === "parent"
      ? Promise.resolve(null)
      : loader.getRankEstimate().catch(() => null),
  ]);

  return { card, estimate: estimate ?? card.rank ?? null };
}
