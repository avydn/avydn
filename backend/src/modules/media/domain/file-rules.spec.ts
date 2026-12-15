import {
  MAX_HOMEWORK_IMAGE_BYTES,
  assertHomeworkImage,
  homeworkObjectKey,
  sniffImageMime,
} from './file-rules';

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);
const WEBP = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);

describe('homework image rules', () => {
  it('sniffs jpeg png and webp magic bytes', () => {
    expect(sniffImageMime(JPEG)).toBe('image/jpeg');
    expect(sniffImageMime(PNG)).toBe('image/png');
    expect(sniffImageMime(WEBP)).toBe('image/webp');
    expect(sniffImageMime(Uint8Array.from([0x47, 0x49, 0x46]))).toBeNull();
  });

  it('rejects oversized or mismatched files', () => {
    expect(() =>
      assertHomeworkImage({
        bytes: JPEG,
        declaredMime: 'image/gif',
        sizeBytes: JPEG.byteLength,
      }),
    ).toThrow(/هم‌خوان/);

    expect(() =>
      assertHomeworkImage({
        bytes: JPEG,
        declaredMime: 'image/jpeg',
        sizeBytes: MAX_HOMEWORK_IMAGE_BYTES + 1,
      }),
    ).toThrow(/۵ مگابایت/);
  });

  it('accepts a jpeg whose declared type is image/jpg', () => {
    expect(
      assertHomeworkImage({
        bytes: JPEG,
        declaredMime: 'image/jpg',
        sizeBytes: JPEG.byteLength,
      }),
    ).toBe('image/jpeg');
  });

  it('builds a homework object key', () => {
    expect(
      homeworkObjectKey({
        userId: 'u1',
        conversationId: 'c1',
        attachmentId: 'a1',
        mime: 'image/jpeg',
      }),
    ).toBe('homework/u1/c1/a1.jpg');
  });
});
