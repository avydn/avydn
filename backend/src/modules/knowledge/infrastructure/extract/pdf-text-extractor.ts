import { extractText } from 'unpdf';
import { KnowledgeDomainError } from '../../domain/knowledge.errors';

export type ExtractedPage = { page: number; text: string };

/** Pure-JS extraction. OCR of scanned PDFs stays in the tutor attachments. */
export async function extractTextFromPdf(
  bytes: Uint8Array,
): Promise<ExtractedPage[]> {
  try {
    // unpdf rejects Node Buffers ("provide binary data as Uint8Array");
    // upload controllers hand us the Buffer from `part.toBuffer()` (#27).
    const result = await extractText(new Uint8Array(bytes), {
      mergePages: false,
    });
    return result.text
      .map((text, index) => ({ page: index + 1, text }))
      .filter((item) => item.text.trim().length > 0);
  } catch {
    throw new KnowledgeDomainError(
      'EXTRACTION_FAILED',
      'متن قابل استخراج نبود.',
    );
  }
}

export function extractTextFromPlain(
  bytes: Uint8Array,
): Promise<ExtractedPage[]> {
  const text = Buffer.from(bytes).toString('utf8');
  return Promise.resolve(text.trim() ? [{ page: 1, text }] : []);
}
