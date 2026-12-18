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
