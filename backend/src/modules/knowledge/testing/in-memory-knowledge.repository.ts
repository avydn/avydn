/* eslint-disable @typescript-eslint/require-await */
import { cosine } from './fake-embedding.provider';
import type {
  ChunkMetadata,
  KnowledgeDocumentRecord,
  KnowledgeListQuery,
  KnowledgeListResult,
  KnowledgeRepository,
  KnowledgeSearchHit,
  NewKnowledgeChunk,
  NewKnowledgeDocument,
} from '../infrastructure/persistence/knowledge.repository';

type StoredChunk = NewKnowledgeChunk & { documentId: string };

export class InMemoryKnowledgeRepository implements KnowledgeRepository {
  private readonly documents = new Map<string, KnowledgeDocumentRecord>();
  private readonly chunks: StoredChunk[] = [];

  async createDocument(
    input: NewKnowledgeDocument,
  ): Promise<KnowledgeDocumentRecord> {
    const now = new Date();
    const record: KnowledgeDocumentRecord = {
      id: input.id,
      title: input.title,
      subject: input.subject,
      grade: input.grade ?? null,
      track: input.track ?? null,
      sourceType: input.sourceType ?? 'textbook',
      sourceId: input.sourceId ?? null,
      objectKey: input.objectKey ?? null,
      mime: input.mime ?? null,
      contentHash: input.contentHash,
      status: 'pending',
      chunkCount: 0,
      errorMessage: null,
      createdByUserId: input.createdByUserId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.documents.set(record.id, record);
    return { ...record };
  }

  async findByHash(hash: string): Promise<KnowledgeDocumentRecord | null> {
    const found = [...this.documents.values()]
      .filter((item) => item.contentHash === hash)
      .sort((a, b) =>
        a.status === 'ready' ? -1 : b.status === 'ready' ? 1 : 0,
      )[0];
    return found ? { ...found } : null;
  }

  async findById(id: string): Promise<KnowledgeDocumentRecord | null> {
    const found = this.documents.get(id);
    return found ? { ...found } : null;
  }

  async list(query: KnowledgeListQuery): Promise<KnowledgeListResult> {
    const all = [...this.documents.values()]
      .filter((item) => !query.subject || item.subject === query.subject)
      .filter((item) => query.grade === undefined || item.grade === query.grade)
      .filter((item) => !query.status || item.status === query.status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (query.page - 1) * query.pageSize;
    return {
      items: all
        .slice(start, start + query.pageSize)
        .map((item) => ({ ...item })),
      total: all.length,
    };
  }

  async updateStatus(
    id: string,
    status: KnowledgeDocumentRecord['status'],
    patch?: { chunkCount?: number; errorMessage?: string | null },
  ): Promise<KnowledgeDocumentRecord> {
    const found = this.documents.get(id);
    if (!found) throw new Error('document not found');
    found.status = status;
    if (patch?.chunkCount !== undefined) found.chunkCount = patch.chunkCount;
    if (patch?.errorMessage !== undefined) {
      found.errorMessage = patch.errorMessage;
    }
    found.updatedAt = new Date();
    return { ...found };
  }

  async claimForProcessing(id: string): Promise<boolean> {
    const found = this.documents.get(id);
    if (!found) return false;
    if (found.status !== 'pending' && found.status !== 'failed') return false;
    found.status = 'processing';
    found.updatedAt = new Date();
    return true;
  }

  async delete(id: string): Promise<boolean> {
    for (let i = this.chunks.length - 1; i >= 0; i -= 1) {
      if (this.chunks[i]?.documentId === id) this.chunks.splice(i, 1);
    }
    return this.documents.delete(id);
  }

  async listChunks(
    documentId: string,
  ): Promise<Array<Omit<NewKnowledgeChunk, 'id' | 'embedding'>>> {
    return this.chunks
      .filter((chunk) => chunk.documentId === documentId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex)
      .map((chunk) => ({
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        metadata: chunk.metadata,
      }));
  }

  async deleteChunks(documentId: string): Promise<void> {
    for (let i = this.chunks.length - 1; i >= 0; i -= 1) {
      if (this.chunks[i]?.documentId === documentId) this.chunks.splice(i, 1);
    }
  }

  async insertChunks(
    documentId: string,
    chunks: NewKnowledgeChunk[],
  ): Promise<void> {
    for (const chunk of chunks) {
      this.chunks.push({ ...chunk, documentId });
    }
  }

  async search(input: {
    embedding: number[];
    subject?: string | null;
    grade?: number | null;
    topK: number;
    minScore: number;
  }): Promise<KnowledgeSearchHit[]> {
    return this.chunks
      .map((chunk) => {
        const doc = this.documents.get(chunk.documentId);
        const meta: ChunkMetadata = chunk.metadata;
        return {
          chunkId: chunk.id,
          documentId: chunk.documentId,
          title: doc?.title ?? '',
          subject: doc?.subject ?? '',
          grade: doc?.grade ?? null,
          page: meta.page,
          content: chunk.content,
          score: cosine(chunk.embedding, input.embedding),
        };
      })
      .filter(
        (hit) =>
          this.documents.get(hit.documentId)?.status === 'ready' &&
          (!input.subject || hit.subject === input.subject) &&
          (input.grade === undefined ||
            input.grade === null ||
            hit.grade === input.grade) &&
          hit.score >= input.minScore,
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, input.topK);
  }
}
