export const MAX_KNOWLEDGE_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_KNOWLEDGE_TEXT_CHARS = 500_000;

export type KnowledgeMime = 'application/pdf' | 'text/plain';

export function normalizeKnowledgeMime(value: string | undefined): string {
  return (value ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

export function sniffKnowledgeMime(bytes: Uint8Array): KnowledgeMime | null {
  const signature = String.fromCharCode(...bytes.slice(0, 5));
  if (signature === '%PDF-') return 'application/pdf';
  return 'text/plain';
}

export function assertKnowledgeFile(input: {
  bytes: Uint8Array;
  declaredMime?: string;
  sizeBytes: number;
}): KnowledgeMime {
  if (input.sizeBytes <= 0) {
    throw new Error('فایل خالی است.');
  }
  if (input.sizeBytes > MAX_KNOWLEDGE_FILE_BYTES) {
    throw new Error('حجم فایل باید حداکثر ۲۰ مگابایت باشد.');
  }
  const sniffed = sniffKnowledgeMime(input.bytes);
  const declared = normalizeKnowledgeMime(input.declaredMime);
  if (!sniffed) throw new Error('فقط فایل PDF یا متنی پذیرفته می‌شود.');
  if (declared && declared !== 'application/pdf' && declared !== 'text/plain') {
    throw new Error('فقط فایل PDF یا متنی پذیرفته می‌شود.');
  }
  if (declared === 'application/pdf' && sniffed !== 'application/pdf') {
    throw new Error('نوع فایل با محتوای آن همخوان نیست.');
  }
  if (sniffed === 'application/pdf') {
    const asText = Buffer.from(input.bytes.slice(0, 1024)).toString('utf8');
    if (asText.includes('<script')) {
      throw new Error('نوع فایل با محتوای آن همخوان نیست.');
    }
  }
  return sniffed;
}

export function assertKnowledgeText(text: string): void {
  if (text.trim().length === 0) {
    throw new Error('متنی برای ذخیره وجود ندارد.');
  }
  if (text.length > MAX_KNOWLEDGE_TEXT_CHARS) {
    throw new Error('متن بیش از حد طولانی است.');
  }
}
