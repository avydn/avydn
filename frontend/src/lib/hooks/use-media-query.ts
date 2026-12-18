"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind's `lg` breakpoint: below it, app sidebars are slide-over drawers. */
export const MOBILE_QUERY = "(max-width: 1023px)";

/**
 * Tracks a CSS media query (#185). The server render and the hydration pass
 * use `false` (desktop), then the real value applies; subscribers re-render on
 * viewport changes so a drawer can switch between its mobile (inert / modal)
 * and desktop (static sidebar) accessibility models.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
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
