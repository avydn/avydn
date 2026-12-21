import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import type {
  ChunkMetadata,
  KnowledgeDocumentRecord,
  KnowledgeListQuery,
  KnowledgeListResult,
  KnowledgeRepository,
  KnowledgeSearchHit,
  NewKnowledgeChunk,
  NewKnowledgeDocument,
} from './knowledge.repository';

type DocumentRow = {
  id: string;
  title: string;
  subject: string;
  grade: number | null;
  track: string | null;
  sourceType: string;
  sourceId: string | null;
  objectKey: string | null;
  mime: string | null;
  contentHash: string | null;
  status: string;
  chunkCount: number;
  errorMessage: string | null;
  createdByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type SearchRow = {
  id: string;
  content: string;
  metadata_json: unknown;
  document_id: string;
  title: string;
  subject: string;
  grade: number | null;
  score: number;
};

@Injectable()
export class PrismaKnowledgeRepository implements KnowledgeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createDocument(
    input: NewKnowledgeDocument,
  ): Promise<KnowledgeDocumentRecord> {
    const row = await this.prisma.knowledgeDocument.create({
      data: {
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
        createdByUserId: input.createdByUserId ?? null,
      },
    });
    return mapDocument(row);
  }

  async findByHash(hash: string): Promise<KnowledgeDocumentRecord | null> {
    const row = await this.prisma.knowledgeDocument.findFirst({
      where: { contentHash: hash },
      orderBy: { status: 'desc' },
    });
    return row ? mapDocument(row) : null;
  }

  async findById(id: string): Promise<KnowledgeDocumentRecord | null> {
    const row = await this.prisma.knowledgeDocument.findUnique({
      where: { id },
    });
    return row ? mapDocument(row) : null;
  }

  async list(query: KnowledgeListQuery): Promise<KnowledgeListResult> {
    const where = {
      ...(query.subject ? { subject: query.subject } : {}),
      ...(query.grade !== undefined ? { grade: query.grade } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.knowledgeDocument.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.knowledgeDocument.count({ where }),
    ]);
    return { items: rows.map(mapDocument), total };
  }

  async updateStatus(
    id: string,
    status: KnowledgeDocumentRecord['status'],
    patch?: { chunkCount?: number; errorMessage?: string | null },
  ): Promise<KnowledgeDocumentRecord> {
    const row = await this.prisma.knowledgeDocument.update({
      where: { id },
      data: {
        status,
        ...(patch?.chunkCount !== undefined
          ? { chunkCount: patch.chunkCount }
          : {}),
        ...(patch?.errorMessage !== undefined
          ? { errorMessage: patch.errorMessage }
          : {}),
      },
    });
    return mapDocument(row);
  }

  async claimForProcessing(id: string): Promise<boolean> {
    const result = await this.prisma.knowledgeDocument.updateMany({
      where: { id, status: { in: ['pending', 'failed'] } },
      data: { status: 'processing' },
    });
    return result.count > 0;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.prisma.knowledgeDocument.deleteMany({
      where: { id },
    });
    return result.count > 0;
  }

  async listChunks(
    documentId: string,
  ): Promise<Array<Omit<NewKnowledgeChunk, 'id' | 'embedding'>>> {
    const rows = await this.prisma.knowledgeChunk.findMany({
      where: { documentId },
      orderBy: { chunkIndex: 'asc' },
    });
    return rows.map((row) => ({
      chunkIndex: row.chunkIndex,
      content: row.content,
      tokenCount: row.tokenCount,
      metadata: row.metadataJson as ChunkMetadata,
    }));
  }

  async deleteChunks(documentId: string): Promise<void> {
    await this.prisma.knowledgeChunk.deleteMany({ where: { documentId } });
  }

  async insertChunks(
    documentId: string,
    chunks: NewKnowledgeChunk[],
  ): Promise<void> {
    if (chunks.length === 0) return;
    await this.prisma.$transaction(async (tx) => {
      for (const chunk of chunks) {
        const vector = vectorLiteral(chunk.embedding);
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO knowledge_chunks
            (id, document_id, chunk_index, content, token_count, embedding, metadata_json)
          VALUES
            (${chunk.id}::uuid, ${documentId}::uuid, ${chunk.chunkIndex}, ${chunk.content},
             ${chunk.tokenCount}, ${vector}::vector, ${JSON.stringify(chunk.metadata)}::jsonb)
          ON CONFLICT (document_id, chunk_index) DO UPDATE SET
            content = EXCLUDED.content, token_count = EXCLUDED.token_count,
            embedding = EXCLUDED.embedding, metadata_json = EXCLUDED.metadata_json
        `);
      }
    });
  }

  async search(input: {
    embedding: number[];
    subject?: string | null;
    grade?: number | null;
    topK: number;
    minScore: number;
  }): Promise<KnowledgeSearchHit[]> {
    const vector = vectorLiteral(input.embedding);
    const rows = await this.prisma.$queryRaw<SearchRow[]>(Prisma.sql`
      SELECT c.id, c.content, c.metadata_json, d.id AS document_id,
             d.title, d.subject, d.grade,
             1 - (c.embedding <=> ${vector}::vector) AS score
      FROM knowledge_chunks c
      JOIN knowledge_documents d ON d.id = c.document_id
      WHERE d.status = 'ready'
        AND (${input.subject ?? null}::text IS NULL OR d.subject = ${input.subject ?? null}::text)
        AND (${input.grade ?? null}::int IS NULL OR d.grade = ${input.grade ?? null}::int)
        AND c.embedding IS NOT NULL
      ORDER BY c.embedding <=> ${vector}::vector
      LIMIT ${input.topK}
    `);
    return rows
      .map((row) => {
        const metadata = row.metadata_json as ChunkMetadata | null;
        return {
          chunkId: row.id,
          documentId: row.document_id,
          title: row.title,
          subject: row.subject,
          grade: row.grade,
          page: metadata?.page ?? null,
          content: row.content,
          score: Number(row.score),
        };
      })
      .filter((hit) => hit.score >= input.minScore);
  }
}

function vectorLiteral(embedding: number[]): string {
  return `[${embedding.map((value) => value.toFixed(6)).join(',')}]`;
}

function mapDocument(row: DocumentRow): KnowledgeDocumentRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    grade: row.grade,
    track: row.track,
    sourceType: row.sourceType as KnowledgeDocumentRecord['sourceType'],
    sourceId: row.sourceId,
    objectKey: row.objectKey,
    mime: row.mime,
    contentHash: row.contentHash,
    status: row.status as KnowledgeDocumentRecord['status'],
    chunkCount: row.chunkCount,
    errorMessage: row.errorMessage,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
