export type ChunkDraft = {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  metadata: { page: number | null; section: string | null };
};

export type ChunkInput = {
  text: string;
  page?: number | null;
  section?: string | null;
};

export type ChunkOptions = {
  targetWords?: number;
  overlapWords?: number;
  minWords?: number;
};

const DEFAULT_TARGET = 500;
const DEFAULT_OVERLAP = 80;
const DEFAULT_MIN = 40;

/** Strip HTML tags and collapse repeated whitespace without changing words. */
export function normalizeText(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\u00a0]+/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ +\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Repeated identical short lines across pages are headers/footers. Remove them
 * before chunking. Never called with user-supplied page content in logs.
 */
export function stripRepeatedLines(pages: string[]): string[] {
  if (pages.length < 3) return pages;
  const counts = new Map<string, number>();
  for (const page of pages) {
    const seen = new Set(
      page
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && line.length <= 120),
    );
    for (const line of seen) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.7));
  const repeated = new Set(
    [...counts.entries()]
      .filter(([, count]) => count >= threshold)
      .map(([line]) => line),
  );
  if (repeated.size === 0) return pages;
  return pages.map((page) =>
    page
      .split('\n')
      .filter((line) => !repeated.has(line.trim()))
      .join('\n'),
  );
}

const HEADING_PATTERN = /^\s*(فصل|بخش|مبحث|قسمت)\s+\S+.*$/u;

export function detectSection(text: string): string | null {
  const line = text.split('\n').find((item) => HEADING_PATTERN.test(item));
  return line ? line.trim().slice(0, 200) : null;
}

/**
 * Word-based chunking with overlap. Sentence boundaries are preferred when a
 * window ends close to the target size; words are never split.
 */
export function chunkText(
  input: ChunkInput,
  options: ChunkOptions = {},
): ChunkDraft[] {
  const target = clamp(options.targetWords ?? DEFAULT_TARGET, 40, 2000);
  const overlap = clamp(options.overlapWords ?? DEFAULT_OVERLAP, 0, target - 1);
  const minWords = clamp(options.minWords ?? DEFAULT_MIN, 0, target);
  const text = normalizeText(input.text);
  if (!text) return [];

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const section = input.section ?? detectSection(text);
  const page = input.page ?? null;
  const windows: Array<{ start: number; end: number }> = [];
  let start = 0;
  while (start < words.length) {
    const idealEnd = Math.min(start + target, words.length);
    let end = idealEnd;
    if (end < words.length) {
      const lower = start + Math.floor(target * 0.85);
      for (let i = idealEnd; i >= lower; i -= 1) {
        if (/[.!؟?؛]$/u.test(words[i - 1] ?? '')) {
          end = i;
          break;
        }
      }
    }
    windows.push({ start, end });
    if (end >= words.length) break;
    start = Math.max(start + 1, end - overlap);
  }

  // A short trailing window is folded into the previous chunk unless it is
  // the only window; this avoids near-empty chunks.
  if (
    windows.length > 1 &&
    windows[windows.length - 1].end - windows[windows.length - 1].start <
      minWords
  ) {
    const last = windows.pop();
    if (last) {
      const previous = windows[windows.length - 1];
      if (previous) previous.end = last.end;
    }
  }

  return windows.map((window, chunkIndex) => {
    const content = words.slice(window.start, window.end).join(' ');
    return {
      chunkIndex,
      content,
      tokenCount: Math.ceil(content.length / 4),
      metadata: { page, section },
    };
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}
