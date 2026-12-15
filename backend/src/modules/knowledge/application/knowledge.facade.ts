import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { assertKnowledgeFile } from '../domain/file-rules';
import { KnowledgeDomainError } from '../domain/knowledge.errors';
import type { KnowledgeDocumentRecord } from '../infrastructure/persistence/knowledge.repository';
import type { KnowledgeSearchResult } from './search-knowledge.use-case';
import {
  DeleteKnowledgeDocumentUseCase,
  GetKnowledgeDocumentUseCase,
  ListKnowledgeUseCase,
  parseTextDocumentInput,
  ReindexKnowledgeDocumentUseCase,
  hashText,
  type CreateTextDocumentInput,
} from './manage-knowledge.use-cases';
import { IngestKnowledgeDocumentUseCase } from './ingest-document.use-case';
import { SearchKnowledgeUseCase } from './search-knowledge.use-case';

export type UploadKnowledgeInput = {
  bytes: Uint8Array;
  declaredMime?: string;
  title?: string;
  subject?: string;
  grade?: number;
  track?: string;
};

@Injectable()
export class KnowledgeFacade {
  private readonly logger = new Logger(KnowledgeFacade.name);
  private readonly pending = new Set<Promise<unknown>>();

  constructor(
    private readonly ingest: IngestKnowledgeDocumentUseCase,
    private readonly search: SearchKnowledgeUseCase,
    private readonly list: ListKnowledgeUseCase,
    private readonly get: GetKnowledgeDocumentUseCase,
    private readonly remove: DeleteKnowledgeDocumentUseCase,
    private readonly reindex: ReindexKnowledgeDocumentUseCase,
  ) {}

  async ingestText(
    authUser: AuthUser,
    input: CreateTextDocumentInput,
  ): Promise<KnowledgeDocumentRecord> {
    const parsed = parseTextDocumentInput(input);
    const hash = hashText(parsed.content);
    return this.startAndProcess(authUser, {
      id: randomUUID(),
      title: parsed.title,
      subject: parsed.subject,
      grade: parsed.grade ?? null,
      track: parsed.track ?? null,
      sourceType: parsed.sourceType ?? 'textbook',
      sourceId: parsed.sourceId ?? null,
      contentHash: hash,
      createdByUserId: authUser.id,
      content: parsed.content,
      mime: 'text/plain',
    });
  }

  async ingestFile(
    authUser: AuthUser,
    input: UploadKnowledgeInput,
  ): Promise<KnowledgeDocumentRecord> {
    let mime: 'application/pdf' | 'text/plain';
    try {
      mime = assertKnowledgeFile({
        bytes: input.bytes,
        declaredMime: input.declaredMime,
        sizeBytes: input.bytes.byteLength,
      });
    } catch (error) {
      throw new KnowledgeDomainError(
        'VALIDATION',
        error instanceof Error ? error.message : 'فایل نامعتبر است.',
      );
    }
    const title = (input.title ?? '').trim();
    const subject = (input.subject ?? '').trim();
    if (title.length < 2 || title.length > 200 || !subject) {
      throw new KnowledgeDomainError(
        'VALIDATION',
        'عنوان و درس سند را مشخص کنید.',
      );
    }
    return this.startAndProcess(authUser, {
      id: randomUUID(),
      title,
      subject,
      grade: input.grade ?? null,
      track: input.track ?? null,
      sourceType: 'textbook',
      contentHash: hashText(Buffer.from(input.bytes).toString('base64')),
      createdByUserId: authUser.id,
      bytes: input.bytes,
      mime,
      objectKey: null,
    });
  }

  listDocuments(
    authUser: AuthUser,
    query: Parameters<ListKnowledgeUseCase['execute']>[1],
  ) {
    return this.list.execute(authUser, query);
  }

  getDocument(authUser: AuthUser, id: string) {
    return this.get.execute(authUser, id);
  }

  removeDocument(authUser: AuthUser, id: string) {
    return this.remove.execute(authUser, id);
  }

  reindexDocument(authUser: AuthUser, id: string) {
    return this.reindex.execute(authUser, id);
  }

  searchDocuments(
    authUser: AuthUser,
    input: { query: string; subject?: string; grade?: number; topK?: number },
  ): Promise<KnowledgeSearchResult> {
    return this.searchForAgent(input, authUser);
  }

  /** Trusted entry for the tutor tool; caller has already authorized access. */
  searchForAgent(
    input: { query: string; subject?: string; grade?: number; topK?: number },
    authUser?: AuthUser,
  ): Promise<KnowledgeSearchResult> {
    if (!authUser || authUser.role !== 'platform_admin') {
      // Callers pass an admin user for the admin search route. The tutor path
      // omits it and is already gated by the conversation ownership check.
      if (authUser) {
        throw new KnowledgeDomainError(
          'FORBIDDEN',
          'جستجوی دانشنامه فقط برای مدیر پلتفرم در دسترس است.',
        );
      }
    }
    return this.search.execute(input);
  }

  /** Test/demo helper: wait for in-process ingestion to settle. */
  async waitForIdle(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  private async startAndProcess(
    authUser: AuthUser,
    input: Parameters<IngestKnowledgeDocumentUseCase['start']>[0],
  ): Promise<KnowledgeDocumentRecord> {
    if (authUser.role !== 'platform_admin') {
      throw new KnowledgeDomainError(
        'FORBIDDEN',
        'دانشنامه فقط برای مدیر پلتفرم در دسترس است.',
      );
    }
    const document = await this.ingest.start(input);
    if (document.status === 'ready') return document;
    const task = this.ingest
      .process(document.id, input)
      .catch((error: unknown) => {
        // Never log document content; just record that processing failed.
        this.logger.warn(
          `Knowledge ingestion failed: ${error instanceof Error ? error.message : 'unknown'}`,
        );
        if (error instanceof KnowledgeDomainError) return;
      });
    this.pending.add(task);
    void task.finally(() => this.pending.delete(task));
    return document;
  }
}
