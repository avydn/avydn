// Latest-request-wins guard for StudyWorkspace.reload() (#249).
//
// Switching range, page or subject filter fires overlapping reloads; without a
// sequence guard the older response can settle last and overwrite the newer
// one. Keeping the settle decision pure lets the node Vitest environment cover
// it without a DOM.

/**
 * Writes the response of `seq` only while it is still the latest request.
 * A stale rejection is swallowed too: the older request must not surface an
 * error over data the newer request already loaded.
 */
export async function applyLatestResponse<T>(
  seq: number,
  latest: () => number,
  response: Promise<T>,
  apply: (value: T) => void,
): Promise<void> {
  let value: T;
  try {
    value = await response;
  } catch (error) {
    if (seq !== latest()) return;
    throw error;
  }
  if (seq !== latest()) return;
  apply(value);
}
