/* eslint-disable @typescript-eslint/require-await */
import { createHash } from 'crypto';
import type { EmbeddingProvider } from '../infrastructure/embedding/embedding.provider';

/** Deterministic hash embedding: identical text always yields the same vector. */
export class FakeEmbeddingProvider implements EmbeddingProvider {
  readonly dimensions: number;
  readonly available = true;

  constructor(dimensions = 1536) {
    this.dimensions = dimensions;
  }

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.vectorFor(text));
  }

  private vectorFor(text: string): number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    if (tokens.length === 0) return vector;
    for (const token of tokens) {
      const digest = createHash('sha256').update(token).digest();
      for (let i = 0; i < this.dimensions; i += 1) {
        vector[i] = (vector[i] ?? 0) + digest[i % digest.length] / 255 - 0.5;
      }
    }
    return normalize(vector);
  }
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot;
}

function normalize(vector: number[]): number[] {
  const magnitude = Math.sqrt(vector.reduce((sum, n) => sum + n * n, 0));
  if (magnitude === 0) return vector;
  return vector.map((n) => n / magnitude);
}
