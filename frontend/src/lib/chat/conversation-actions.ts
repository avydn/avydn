// Pure rules for the per-conversation row controls (#209). Kept DOM-free so
// the node Vitest suite can pin the keyboard contract and the labels that
// must match the action they describe.

export type RenameKeyAction = "save" | "cancel" | null;

/**
 * Inline rename keyboard contract: Enter saves, Escape cancels, every other
 * key stays in the input.
 */
export function renameKeyAction(key: string): RenameKeyAction {
  if (key === "Enter") return "save";
  if (key === "Escape") return "cancel";
  return null;
}

/**
 * The pencil toggles rename in normal mode and saves the draft while the
 * rename editor is open.
 */
export function renameToggleLabel(renaming: boolean, title: string): string {
  return renaming ? "ذخیرهٔ عنوان" : `تغییر نام ${title}`;
}

/**
 * In the archive view the archive button must unarchive, not archive again.
 */
export function archiveToggleLabel(
  archivedView: boolean,
  title: string,
): string {
  return archivedView ? `خروج از بایگانی ${title}` : `بایگانی ${title}`;
}
