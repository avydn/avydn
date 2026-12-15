import { MediaDomainError } from './media.errors';

export const MAX_HOMEWORK_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_HOMEWORK_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type HomeworkImageMime = (typeof ALLOWED_HOMEWORK_MIMES)[number];

const MIME_EXTENSION: Record<HomeworkImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function extensionForMime(mime: HomeworkImageMime): string {
  return MIME_EXTENSION[mime];
}

export function sniffImageMime(bytes: Uint8Array): HomeworkImageMime | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function normalizeDeclaredMime(value: string | undefined): string {
  const raw = (value ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (raw === 'image/jpg') return 'image/jpeg';
  return raw;
}

export function assertHomeworkImage(input: {
  bytes: Uint8Array;
  declaredMime?: string;
  sizeBytes: number;
}): HomeworkImageMime {
  if (input.sizeBytes <= 0) {
    throw new MediaDomainError('VALIDATION', 'فایل خالی است.');
  }
  if (input.sizeBytes > MAX_HOMEWORK_IMAGE_BYTES) {
    throw new MediaDomainError(
      'VALIDATION',
      'حجم عکس باید حداکثر ۵ مگابایت باشد.',
    );
  }

  const sniffed = sniffImageMime(input.bytes);
  if (!sniffed) {
    throw new MediaDomainError(
      'VALIDATION',
      'فقط عکس jpeg، png یا webp پذیرفته می‌شود.',
    );
  }

  const declared = normalizeDeclaredMime(input.declaredMime);
  if (declared && declared !== sniffed) {
    throw new MediaDomainError(
      'VALIDATION',
      'نوع فایل با محتوای عکس هم‌خوان نیست.',
    );
  }

  return sniffed;
}

export function homeworkObjectKey(input: {
  userId: string;
  conversationId: string;
  attachmentId: string;
  mime: HomeworkImageMime;
}): string {
  return `homework/${input.userId}/${input.conversationId}/${input.attachmentId}.${extensionForMime(input.mime)}`;
}
