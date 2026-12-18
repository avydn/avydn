"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind's `lg` breakpoint: below it, app sidebars are slide-over drawers. */
export const MOBILE_QUERY = "(max-width: 1023px)";

/**
 * Subscribe to a media query's change events (#185); returns the
 * unsubscribe. Pure DOM wiring so it is unit-testable without a renderer.
 */
export function subscribeMediaQuery(
  query: string,
  onChange: () => void,
): () => void {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * Tracks a CSS media query (#185). The server render and the hydration pass
 * use `false` (desktop), then the real value applies; subscribers re-render on
 * viewport changes so a drawer can switch between its mobile (inert / modal)
 * and desktop (static sidebar) accessibility models.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeMediaQuery(query, onChange),
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useIsMobile(): boolean {
  return useMediaQuery(MOBILE_QUERY);
}
