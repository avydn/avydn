export const TITLE_MIN = 2;
export const TITLE_MAX = 120;

/** Escapes ILIKE wildcards so a search term is treated literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function validateConversationTitle(title: string): string {
  const trimmed = (title ?? '').trim().replace(/\s+/g, ' ');
  if (trimmed.length < TITLE_MIN || trimmed.length > TITLE_MAX) {
    throw new Error('عنوان گفتگو باید بین ۲ تا ۱۲۰ نویسه باشد.');
  }
  return trimmed;
}

export function matchesPreview(
  title: string,
  preview: string,
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase('fa');
  if (!needle) return true;
  return (
    title.toLocaleLowerCase('fa').includes(needle) ||
    preview.toLocaleLowerCase('fa').includes(needle)
  );
}
