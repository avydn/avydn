/**
 * Visibility classes for responsive slide-over drawers (#125).
 *
 * Below `lg` these drawers are layered slide-overs that stay mounted while
 * closed; the transform alone only moves them off-screen, leaving every link
 * in the tab order and the accessibility tree (WCAG 2.4.3). `visibility:
 * hidden` removes descendants from both, while the transform transition still
 * plays. The `max-lg:` variant leaves the `lg` layout untouched, where the
 * same element is a static, always-visible sidebar.
 *
 * The paired `visible` class is needed because `invisible` would otherwise
 * keep the drawer hidden while it slides back in.
 */
export function drawerVisibilityClass(open: boolean): string {
  return open ? "max-lg:visible" : "max-lg:invisible";
}

/**
 * Accessibility attributes for a responsive drawer that doubles as a static
 * desktop sidebar (#185). Below `lg` it is a layered slide-over:
 * - closed: `inert` + `aria-hidden` keep every link out of the tab order and
 *   the accessibility tree (the class-based `visibility` alone is not enough
 *   once the drawer is a modal);
 * - open: a labelled modal dialog, paired with `useFocusTrap`.
 * At `lg` and up the same element is the always-visible sidebar, so none of
 * those attributes may leak into the desktop layout (`inert` cannot be undone
 * by CSS).
 */
export type DrawerA11yProps = {
  "aria-label": string;
  role?: "dialog";
  "aria-modal"?: true;
  inert?: boolean;
  "aria-hidden"?: true;
};

export function drawerA11yProps(
  isMobile: boolean,
  open: boolean,
  labels: { dialog: string; region: string },
): DrawerA11yProps {
  if (!isMobile) return { "aria-label": labels.region };
  if (!open) {
    return { "aria-label": labels.region, inert: true, "aria-hidden": true };
  }
  return { role: "dialog", "aria-modal": true, "aria-label": labels.dialog };
}

/**
 * Whether the page behind a drawer must be `inert` (#185). An open mobile
 * drawer is a modal overlay, so the content behind it leaves pointer and
 * accessibility-tree interaction; the desktop sidebar is static and never
 * blocks the page.
 */
export function drawerBackgroundInert(isMobile: boolean, open: boolean): boolean {
  return isMobile && open;
}
