import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { chunkText, stripRepeatedLines } from '../domain/chunking';
import { KnowledgeDomainError } from '../domain/knowledge.errors';
import type { EmbeddingProvider } from '../infrastructure/embedding/embedding.provider';
import { EMBEDDING_PROVIDER } from '../infrastructure/embedding/embedding.provider';
import {
  extractTextFromPdf,
  extractTextFromPlain,
  type ExtractedPage,
} from '../infrastructure/extract/pdf-text-extractor';
import {
  KNOWLEDGE_REPOSITORY,
  type KnowledgeDocumentRecord,
  type KnowledgeRepository,
  type NewKnowledgeDocument,
} from '../infrastructure/persistence/knowledge.repository';

export type IngestInput = NewKnowledgeDocument & {
  /** Plain text; used by the text endpoint. */
  content?: string;
  /** Raw PDF/text bytes; used by the upload endpoint. */
  bytes?: Uint8Array;
  mime?: 'application/pdf' | 'text/plain';
};

const SAFE_ERROR = 'پردازش سند ناموفق بود. لطفاً متن دیگری امتحان کنید.';

@Injectable()
export class IngestKnowledgeDocumentUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddings: EmbeddingProvider,
    private readonly config: ConfigService,
  ) {}

  async start(input: IngestInput): Promise<KnowledgeDocumentRecord> {
    const existing = await this.repository.findByHash(input.contentHash);
    if (existing) {
      if (existing.status !== 'failed') return existing;
      await this.repository.delete(existing.id);
    }
    try {
      return await this.repository.createDocument({
        ...input,
        mime: input.mime ?? (input.content ? 'text/plain' : undefined),
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      // #239: a concurrent identical upload won the unique content_hash
      // insert between the lookup above and this create. Reuse its row.
      const raced = await this.repository.findByHash(input.contentHash);
      if (raced && raced.status !== 'failed') return raced;
      throw new KnowledgeDomainError(
        'CONFLICT',
        'سند مشابه همزمان در حال ثبت است؛ دوباره تلاش کنید.',
      );
    }
  }

  /** Full in-process pipeline; safe to call repeatedly for the same document. */
  async process(
    documentId: string,
    input: IngestInput,
  ): Promise<KnowledgeDocumentRecord> {
    const document = await this.repository.findById(documentId);
    if (!document || document.status === 'ready') {
      return document ?? this.start(input);
    }
    if (!(await this.repository.claimForProcessing(documentId))) {
      // Another run already owns the document (or it settled under us):
      // return its current snapshot instead of processing it twice (#239).
      return (await this.repository.findById(documentId)) ?? this.start(input);
    }
    try {
      const pages = await this.extract(input);
      const normalized = stripRepeatedLines(pages.map((page) => page.text));
      const drafts = normalized.flatMap((text, index) =>
        chunkText({ text, page: pages[index]?.page ?? index + 1 }),
      );
      if (drafts.length === 0) {
        throw new KnowledgeDomainError(
          'EXTRACTION_FAILED',
          'متن قابل استخراج نبود.',
        );
      }
      const vectors = await this.embeddings.embed(
        drafts.map((draft) => draft.content),
      );
      await this.repository.deleteChunks(documentId);
      await this.repository.insertChunks(
        documentId,
        drafts.map((draft, index) => ({
          id: randomUUID(),
          chunkIndex: draft.chunkIndex,
          content: draft.content,
          tokenCount: draft.tokenCount,
          embedding: vectors[index] ?? [],
          metadata: draft.metadata,
        })),
      );
      return await this.repository.updateStatus(documentId, 'ready', {
        chunkCount: drafts.length,
        errorMessage: null,
      });
    } catch (error) {
      await this.repository.deleteChunks(documentId).catch(() => undefined);
      await this.repository
        .updateStatus(documentId, 'failed', {
          chunkCount: 0,
          errorMessage:
            error instanceof KnowledgeDomainError ? error.message : SAFE_ERROR,
        })
        .catch(() => undefined);
      throw error instanceof KnowledgeDomainError
        ? error
        : new KnowledgeDomainError('UNAVAILABLE', SAFE_ERROR);
    }
  }

  async execute(input: IngestInput): Promise<KnowledgeDocumentRecord> {
    const document = await this.start(input);
    return this.process(document.id, input);
  }

  /** Re-embed the stored chunk text; no original file is needed. */
  async reindex(documentId: string): Promise<KnowledgeDocumentRecord> {
    const document = await this.repository.findById(documentId);
    if (!document) {
      throw new KnowledgeDomainError('NOT_FOUND', 'سند پیدا نشد.');
    }
    await this.repository.updateStatus(documentId, 'processing');
    try {
      const chunks = await this.repository.listChunks(documentId);
      if (chunks.length === 0) {
        throw new KnowledgeDomainError('NOT_FOUND', 'متنی برای بازسازی نیست.');
      }
      const vectors = await this.embeddings.embed(
        chunks.map((chunk) => chunk.content),
      );
      await this.repository.deleteChunks(documentId);
      await this.repository.insertChunks(
        documentId,
        chunks.map((chunk, index) => ({
          ...chunk,
          id: randomUUID(),
          embedding: vectors[index] ?? [],
        })),
      );
      return this.repository.updateStatus(documentId, 'ready', {
        chunkCount: chunks.length,
        errorMessage: null,
      });
    } catch (error) {
      await this.repository
        .updateStatus(documentId, 'failed', {
          errorMessage:
            error instanceof KnowledgeDomainError ? error.message : SAFE_ERROR,
        })
        .catch(() => undefined);
      throw error;
    }
  }

  private async extract(input: IngestInput): Promise<ExtractedPage[]> {
    if (input.bytes) {
      return input.mime === 'application/pdf'
        ? extractTextFromPdf(input.bytes)
        : extractTextFromPlain(input.bytes);
    }
    if (input.content) {
      return [{ page: 1, text: input.content }];
    }
    throw new KnowledgeDomainError('VALIDATION', 'متنی برای ذخیره وجود ندارد.');
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof PrismaClientKnownRequestError && error.code === 'P2002'
  );
}
