import { MAX_KNOWLEDGE_FILE_BYTES, assertKnowledgeFile } from './file-rules';

const TEXT = Buffer.from('مشتق تابع یعنی نرخ تغییرات آن.', 'utf8');

describe('knowledge file rules', () => {
  it('accepts text up to the 20MB limit', () => {
    expect(
      assertKnowledgeFile({
        bytes: TEXT,
        declaredMime: 'text/plain',
        sizeBytes: MAX_KNOWLEDGE_FILE_BYTES,
      }),
    ).toBe('text/plain');
  });

  it('rejects files larger than 20MB', () => {
    expect(() =>
      assertKnowledgeFile({
        bytes: TEXT,
        declaredMime: 'text/plain',
        sizeBytes: MAX_KNOWLEDGE_FILE_BYTES + 1,
      }),
    ).toThrow(/۲۰ مگابایت/);
  });

  it('rejects a pdf-declared file whose content is not a pdf', () => {
    expect(() =>
      assertKnowledgeFile({
        bytes: TEXT,
        declaredMime: 'application/pdf',
        sizeBytes: TEXT.byteLength,
      }),
    ).toThrow(/همخوان/);
  });
});
