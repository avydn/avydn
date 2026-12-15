import {
  chunkText,
  detectSection,
  normalizeText,
  stripRepeatedLines,
} from './chunking';

describe('chunking', () => {
  it('normalizes HTML and whitespace without splitting words', () => {
    expect(normalizeText('  <p>سلام   دنیا</p>\n\n\n测试 ')).toBe(
      'سلام دنیا\n\n测试',
    );
  });

  it('chunks with overlap and stable indices', () => {
    const words = Array.from({ length: 200 }, (_, i) => `و${i}`).join(' ');
    const chunks = chunkText(
      { text: words, page: 3 },
      { targetWords: 50, overlapWords: 10, minWords: 20 },
    );
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.map((item) => item.chunkIndex)).toEqual(
      chunks.map((_, i) => i),
    );
    expect(chunks[0].content.split(' ')).toHaveLength(50);
    expect(chunks[1].content.split(' ')[0]).toBe('و40');
    expect(chunks.every((item) => item.metadata.page === 3)).toBe(true);
  });

  it('prefers a sentence boundary close to the target', () => {
    const words = Array.from({ length: 100 }, (_, i) =>
      i === 45 ? 'پایان.' : `کلمه${i}`,
    ).join(' ');
    const chunks = chunkText(
      { text: words },
      { targetWords: 50, overlapWords: 0, minWords: 10 },
    );
    expect(chunks[0].content.endsWith('پایان.')).toBe(true);
  });

  it('keeps a short document as one chunk and drops a tiny tail', () => {
    expect(chunkText({ text: 'یک متن کوتاه' })).toHaveLength(1);
    const text = Array.from({ length: 62 }, (_, i) => `w${i}`).join(' ');
    const chunks = chunkText(
      { text },
      { targetWords: 50, overlapWords: 5, minWords: 20 },
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content.split(' ')).toHaveLength(62);
  });

  it('detects sections and strips repeated headers/footers', () => {
    expect(detectSection('مقدمه\nفصل اول: تعریف\nمتن')).toBe('فصل اول: تعریف');
    const pages = Array.from(
      { length: 5 },
      (_, i) => `سربرگ ثابت\nمحتوای صفحه ${i}\nپاورقی ثابت`,
    );
    expect(stripRepeatedLines(pages)[0]).not.toContain('سربرگ ثابت');
    expect(stripRepeatedLines(pages)[0]).toContain('محتوای صفحه 0');
  });

  it('returns nothing for empty text', () => {
    expect(chunkText({ text: '   ' })).toEqual([]);
  });
});
