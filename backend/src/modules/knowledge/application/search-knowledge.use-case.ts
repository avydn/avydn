import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EMBEDDING_PROVIDER } from '../infrastructure/embedding/embedding.provider';
import type { EmbeddingProvider } from '../infrastructure/embedding/embedding.provider';
import {
  KNOWLEDGE_REPOSITORY,
  type KnowledgeRepository,
} from '../infrastructure/persistence/knowledge.repository';

export type Citation = {
  documentId: string;
  title: string;
  page: number | null;
  score: number;
};

export type KnowledgeChunkView = {
  content: string;
  citation: Citation;
};

export type KnowledgeSearchResult = {
  chunks: KnowledgeChunkView[];
  context: string;
  citations: Citation[];
  disabled: boolean;
};

@Injectable()
export class SearchKnowledgeUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddings: EmbeddingProvider,
    private readonly config: ConfigService,
  ) {}

  async execute(input: {
    query: string;
    subject?: string;
    grade?: number;
    topK?: number;
  }): Promise<KnowledgeSearchResult> {
    const enabled = this.config.get<boolean>('app.rag.enabled') ?? true;
    if (!enabled || !this.embeddings.available) return disabledResult();

    const configuredTopK = this.config.get<number>('app.rag.topK') ?? 5;
    const topK = Math.min(Math.max(input.topK ?? configuredTopK, 1), 10);
    const minScore = this.config.get<number>('app.rag.minScore') ?? 0.2;

    let embedding: number[];
    try {
      [embedding] = await this.embeddings.embed([input.query]);
    } catch {
      return disabledResult();
    }
    if (!embedding) return disabledResult();

    const hits = await this.repository.search({
      embedding,
      subject: input.subject,
      grade: input.grade,
      topK,
      minScore,
    });
    const chunks = hits.map((hit) => ({
      content: hit.content,
      citation: {
        documentId: hit.documentId,
        title: hit.title,
        page: hit.page,
        score: hit.score,
      },
    }));
    return {
      chunks,
      context: assembleContext(chunks),
      citations: dedupeCitations(chunks.map((item) => item.citation)),
      disabled: false,
    };
  }
}

const MAX_CONTEXT_CHARS = 2500;

function assembleContext(chunks: KnowledgeChunkView[]): string {
  const parts: string[] = [];
  let used = 0;
  for (const chunk of chunks) {
    const header = `<منبع id="${chunk.citation.documentId}:${chunk.citation.page ?? '-'}">\nعنوان: ${chunk.citation.title}\nصفحه: ${chunk.citation.page ?? 'نامشخص'}\n`;
    const room = MAX_CONTEXT_CHARS - used - header.length - 9;
    if (room <= 0) break;
    const body = chunk.content.slice(0, room);
    const block = `${header}${body}\n</منبع>`;
    parts.push(block);
    used += block.length;
  }
  return parts.join('\n\n');
}

export function dedupeCitations(citations: Citation[]): Citation[] {
  const seen = new Set<string>();
  return citations.filter((citation) => {
    const key = `${citation.documentId}:${citation.page ?? '-'}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function disabledResult(): KnowledgeSearchResult {
  return { chunks: [], context: '', citations: [], disabled: true };
}
