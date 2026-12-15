export const MESSAGE_MIN_LENGTH = 1;
export const MESSAGE_MAX_LENGTH = 2000;
export const PREVIEW_MAX_LENGTH = 120;

export function normalizeMessageContent(content: string): string {
  return (content ?? '').trim().replace(/\s+/g, ' ');
}

export function assertMessageContent(content: string): string {
  const normalized = normalizeMessageContent(content);
  if (
    normalized.length < MESSAGE_MIN_LENGTH ||
    normalized.length > MESSAGE_MAX_LENGTH
  ) {
    throw new Error('پیام باید بین ۱ تا ۲۰۰۰ نویسه باشد.');
  }
  if (/<[a-z][^>]*>/i.test(normalized)) {
    throw new Error('پیام نباید شامل HTML باشد.');
  }
  return normalized;
}

export function previewFromContent(content: string): string {
  if (content.length <= PREVIEW_MAX_LENGTH) return content;
  return `${content.slice(0, PREVIEW_MAX_LENGTH - 1)}…`;
}
