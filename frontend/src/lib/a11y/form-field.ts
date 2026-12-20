// Pure aria wiring for the shared `Field` wrapper (#40, #206): a control must
// be named only by its label, marked invalid and described by its own
// hint/error message ids. The React part (useId + cloneElement) lives in
// components/auth/FormFields.tsx; this module stays DOM-free so the node
// Vitest suite can cover the rules (same pattern as focus-trap, #39).

export type FieldControlProps = {
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
  "aria-errormessage"?: string;
};

export type FieldAriaOptions = {
  hint?: string;
  error?: string;
  /** aria-describedby the control already carried before Field wrapped it. */
  describedBy?: string;
};

export type FieldAria = {
  labelId: string;
  hintId?: string;
  errorId?: string;
  controlProps: FieldControlProps;
};

/**
 * Joins whitespace-separated id lists, dropping empties and duplicates so a
 * pre-existing aria-describedby is preserved without repeating ids.
 */
export function mergeDescribedBy(
  ...values: Array<string | null | undefined>
): string | undefined {
  const ids = values
    .flatMap((value) => (value ?? "").split(/\s+/))
    .filter((value) => value.length > 0);
  const unique = ids.filter((value, index) => ids.indexOf(value) === index);
  return unique.length > 0 ? unique.join(" ") : undefined;
}

/**
 * Derives the label/hint/error element ids and the props Field injects on its
 * single control child.
 *
 * - `aria-labelledby` always points at the label text, so the accessible name
 *   is exactly the label and never grows with a hint or error.
 * - The hint is only rendered while there is no error, so it is only
 *   referenced then — never point aria-describedby at an id that is not in
 *   the DOM.
 * - An error is exposed through `aria-errormessage` (with `aria-invalid`), not
 *   duplicated in `aria-describedby`; otherwise screen readers announce it
 *   twice.
 */
export function deriveFieldAria(
  baseId: string,
  { hint, error, describedBy }: FieldAriaOptions = {},
): FieldAria {
  const labelId = `${baseId}-label`;
  const hintId = hint ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const controlProps: FieldControlProps = { "aria-labelledby": labelId };

  if (error) {
    controlProps["aria-invalid"] = true;
    controlProps["aria-errormessage"] = errorId;
  }

  // An error replaces the hint (the hint span is not rendered while the error
  // shows), so never keep describing the control by the hint id then.
  const existing =
    error && hintId
      ? describedBy
          ?.split(/\s+/)
          .filter((describedId) => describedId && describedId !== hintId)
          .join(" ")
      : describedBy;
  const merged = mergeDescribedBy(existing, error ? undefined : hintId);
  if (merged) {
    controlProps["aria-describedby"] = merged;
  }

  return { labelId, hintId, errorId, controlProps };
}
