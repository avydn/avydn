import { createHash } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { assertKnowledgeText } from '../domain/file-rules';
import { KnowledgeDomainError } from '../domain/knowledge.errors';
import {
  KNOWLEDGE_REPOSITORY,
  type KnowledgeDocumentRecord,
  type KnowledgeListQuery,
  type KnowledgeListResult,
  type KnowledgeRepository,
  type KnowledgeSourceType,
} from '../infrastructure/persistence/knowledge.repository';
import { assertPlatformAdmin } from './knowledge-access';
import { IngestKnowledgeDocumentUseCase } from './ingest-document.use-case';

export type CreateTextDocumentInput = {
  title: string;
  subject: string;
  grade?: number;
  track?: string;
  content: string;
  sourceType?: KnowledgeSourceType;
  sourceId?: string;
};

@Injectable()
export class ListKnowledgeUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    query: KnowledgeListQuery,
  ): Promise<KnowledgeListResult> {
    assertPlatformAdmin(authUser);
    return this.repository.list(query);
  }
}

@Injectable()
export class GetKnowledgeDocumentUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
  ): Promise<KnowledgeDocumentRecord> {
    assertPlatformAdmin(authUser);
    const document = await this.repository.findById(id);
    if (!document) {
      throw new KnowledgeDomainError('NOT_FOUND', 'سند پیدا نشد.');
    }
    return document;
  }
}

@Injectable()
export class DeleteKnowledgeDocumentUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<void> {
    assertPlatformAdmin(authUser);
    const deleted = await this.repository.delete(id);
    if (!deleted) {
      throw new KnowledgeDomainError('NOT_FOUND', 'سند پیدا نشد.');
    }
  }
}

@Injectable()
export class ReindexKnowledgeDocumentUseCase {
  constructor(
    @Inject(KNOWLEDGE_REPOSITORY)
    private readonly repository: KnowledgeRepository,
    private readonly ingest: IngestKnowledgeDocumentUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
  ): Promise<KnowledgeDocumentRecord> {
    assertPlatformAdmin(authUser);
    const document = await this.repository.findById(id);
    if (!document) {
      throw new KnowledgeDomainError('NOT_FOUND', 'سند پیدا نشد.');
    }
    return this.ingest.reindex(id);
  }
}

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function parseTextDocumentInput(
  input: CreateTextDocumentInput,
): CreateTextDocumentInput {
  const title = input.title?.trim() ?? '';
  const subject = input.subject?.trim() ?? '';
  const content = input.content ?? '';
  assertKnowledgeText(content);
  if (title.length < 2 || title.length > 200) {
    throw new KnowledgeDomainError(
      'VALIDATION',
      'عنوان سند باید بین ۲ تا ۲۰۰ کاراکتر باشد.',
    );
  }
  if (subject.length === 0 || subject.length > 100) {
    throw new KnowledgeDomainError('VALIDATION', 'درس سند نامعتبر است.');
  }
  return { ...input, title, subject, content };
}
