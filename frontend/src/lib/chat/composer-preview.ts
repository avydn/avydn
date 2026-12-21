// Object-URL lifecycle for the ChatComposer image preview (#252).
//
// The composer revoked its preview URL only on remove/replace/submit, so
// navigating away with an attached image leaked the blob for the document
// lifetime. Both paths now go through one owner over the composer's ref:
// replace/remove/send release eagerly and the unmount cleanup releases
// whatever is left, so a URL is revoked exactly once. Keeping the bookkeeping
// pure lets the node-only test environment cover it without a DOM.

/** Mutable slot holding the preview URL currently owned (a React ref). */
export type PreviewUrlSlot = { current: string | null };

export type RevokeObjectUrl = (url: string) => void;

const defaultRevoke: RevokeObjectUrl = (url) => URL.revokeObjectURL(url);

/** Swap in the next preview URL, revoking the previous one exactly once. */
export function replacePreviewUrl(
  slot: PreviewUrlSlot,
  next: string | null,
  revoke: RevokeObjectUrl = defaultRevoke,
): void {
  if (slot.current && slot.current !== next) revoke(slot.current);
  slot.current = next;
}

/** Revoke the current preview URL (remove/send/unmount) exactly once. */
export function releasePreviewUrl(
  slot: PreviewUrlSlot,
  revoke: RevokeObjectUrl = defaultRevoke,
): void {
  if (!slot.current) return;
  const url = slot.current;
  slot.current = null;
  revoke(url);
}
