// Sticky-bottom autoscroll for the tutor chat thread (#192).
//
// The thread used to scroll to the end on every streamed token, which yanked
// readers who had scrolled up back to the bottom. Keeping the decisions pure
// lets the node test environment cover the threshold and behaviour choice
// without a DOM.

/** Distance from the end (px) still treated as "reader is at the bottom". */
export const NEAR_BOTTOM_THRESHOLD_PX = 80;

export type ScrollMetrics = {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
};

export type ScrollBehavior = "auto" | "smooth";

/**
 * Pixels between the viewport bottom and the content end. Clamped at 0 so
 * overscroll (rubber-band `scrollTop` past the end) still counts as bottom.
 */
export function distanceFromBottom(metrics: ScrollMetrics): number {
  return Math.max(
    0,
    metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight,
  );
}

/** Whether the reader is close enough to the end to keep following the stream. */
export function isNearBottom(
  metrics: ScrollMetrics,
  threshold: number = NEAR_BOTTOM_THRESHOLD_PX,
): boolean {
  return distanceFromBottom(metrics) < threshold;
}

/**
 * Streaming tokens jump instantly (a smooth animation restarted on every
 * token is janky and piles up on weak devices); a new or finished message may
 * animate. Reduced-motion readers never get the animation.
 */
export function resolveScrollBehavior(options: {
  streaming: boolean;
  reduceMotion: boolean;
}): ScrollBehavior {
  return options.streaming || options.reduceMotion ? "auto" : "smooth";
}
