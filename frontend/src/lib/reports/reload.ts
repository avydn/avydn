// Request bookkeeping for the reports workspace (#250).
//
// Switching period or child starts a new report load while the previous one
// may still be in flight, and responses can settle in any order. The workspace
// captures a sequence id before awaiting and guards every setter with
// `isCurrentReportRequest`: a slow response for the previous selection must
// never overwrite the newest card, rank estimate, error or loading state.
// Keeping the rule pure lets the node test environment cover it without a DOM.

/** Mutable sequence shared by the load effect and its cleanup (`useRef`). */
export type ReportRequestSequence = { current: number };

/** Starts one report request; returns the id its response compares against. */
export function beginReportRequest(sequence: ReportRequestSequence): number {
  sequence.current += 1;
  return sequence.current;
}

/** Invalidates every in-flight request (period/child switch, unmount). */
export function invalidateReportRequests(sequence: ReportRequestSequence): void {
  sequence.current += 1;
}

/** True while this response is the newest; older ones must not write state. */
export function isCurrentReportRequest(
  sequence: ReportRequestSequence,
  requestId: number,
): boolean {
  return requestId === sequence.current;
}
