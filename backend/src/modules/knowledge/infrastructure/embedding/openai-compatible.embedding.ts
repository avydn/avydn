import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KnowledgeDomainError } from '../../domain/knowledge.errors';
import type { EmbeddingProvider } from './embedding.provider';

const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 2;

type EmbeddingResponse = {
  data?: Array<{ embedding?: number[]; index?: number }>;
  error?: { message?: string };
};

@Injectable()
export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  private readonly logger = new Logger(OpenAiCompatibleEmbeddingProvider.name);

  constructor(private readonly config: ConfigService) {}

  get dimensions(): number {
    return Number(
      this.config.get<number>('app.rag.embeddingDimensions') ?? 1536,
    );
  }

  get available(): boolean {
    return (
      (this.config.get<boolean>('app.rag.enabled') ?? true) &&
      (this.config.get<string>('app.rag.embeddingApiKey') ?? '').trim().length >
        0
    );
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!this.config.get<boolean>('app.rag.enabled')) {
      throw this.unavailable();
    }
    const apiKey = (
      this.config.get<string>('app.rag.embeddingApiKey') ?? ''
    ).trim();
    if (!apiKey) throw this.unavailable();
    if (texts.length === 0) return [];

    const output: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const vectors = await this.request(batch, apiKey);
      for (const vector of vectors) {
        if (vector.length !== this.dimensions) {
          throw new KnowledgeDomainError(
            'UNAVAILABLE',
            'ابعاد بردارهای جستجو با تنظیمات سرور مطابقت ندارد.',
          );
        }
        output.push(vector);
      }
    }
    return output;
  }

  private async request(batch: string[], apiKey: string): Promise<number[][]> {
    const baseUrl = (
      this.config.get<string>('app.rag.embeddingBaseUrl') ??
      'https://api.openai.com/v1'
    ).replace(/\/+$/, '');
    const model =
      this.config.get<string>('app.rag.embeddingModel') ??
      'text-embedding-3-small';
    const timeoutMs = this.config.get<number>('app.llm.timeoutMs') ?? 60_000;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/embeddings`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ model, input: batch }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        this.logger.warn('Embedding request failed without content');
        if (attempt === MAX_ATTEMPTS) break;
        continue;
      }

      if (response.ok) {
        const payload = (await response
          .json()
          .catch(() => null)) as EmbeddingResponse | null;
        const data = payload?.data ?? [];
        const vectors = data
          .slice()
          .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
          .map((item) => item.embedding)
          .filter((item): item is number[] => Array.isArray(item));
        if (vectors.length !== batch.length) {
          throw new KnowledgeDomainError(
            'UNAVAILABLE',
            'پاسخ سرویس بردارسازی ناقص بود.',
          );
        }
        return vectors;
      }

      this.logger.warn(`Embedding HTTP ${response.status} without payload`);
      if (response.status !== 429 && response.status < 500) {
        throw new KnowledgeDomainError(
          'UNAVAILABLE',
          'سرویس بردارسازی در دسترس نیست.',
        );
      }
      if (attempt === MAX_ATTEMPTS) break;
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
    throw new KnowledgeDomainError(
      'UNAVAILABLE',
      'سرویس بردارسازی در دسترس نیست.',
    );
  }

  private unavailable(): KnowledgeDomainError {
    return new KnowledgeDomainError(
      'UNAVAILABLE',
      'جستجو در دانشنامه در حال حاضر در دسترس نیست.',
    );
  }
}
