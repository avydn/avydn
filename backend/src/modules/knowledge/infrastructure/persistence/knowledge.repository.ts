export type KnowledgeDocumentStatus =
  'pending' | 'processing' | 'ready' | 'failed';
export type KnowledgeSourceType =
  'textbook' | 'question_bank' | 'note' | 'past_exam';

export type KnowledgeDocumentRecord = {
  id: string;
  title: string;
  subject: string;
  grade: number | null;
  track: string | null;
  sourceType: KnowledgeSourceType;
  sourceId: string | null;
  objectKey: string | null;
  mime: string | null;
  contentHash: string | null;
  status: KnowledgeDocumentStatus;
  chunkCount: number;
  errorMessage: string | null;
  createdByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type NewKnowledgeDocument = {
  id: string;
  title: string;
  subject: string;
  grade?: number | null;
  track?: string | null;
  sourceType?: KnowledgeSourceType;
  sourceId?: string | null;
  objectKey?: string | null;
  mime?: string | null;
  contentHash: string;
  createdByUserId?: string | null;
};

export type ChunkMetadata = { page: number | null; section: string | null };

export type NewKnowledgeChunk = {
  id: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  embedding: number[];
  metadata: ChunkMetadata;
};

export type KnowledgeSearchHit = {
  chunkId: string;
  documentId: string;
  title: string;
  subject: string;
  grade: number | null;
  page: number | null;
  content: string;
  score: number;
};

export type KnowledgeListQuery = {
  subject?: string;
  grade?: number;
  status?: KnowledgeDocumentStatus;
  page: number;
  pageSize: number;
};

export type KnowledgeListResult = {
  items: KnowledgeDocumentRecord[];
  total: number;
};

export const KNOWLEDGE_REPOSITORY = Symbol('KNOWLEDGE_REPOSITORY');

export interface KnowledgeRepository {
  createDocument(input: NewKnowledgeDocument): Promise<KnowledgeDocumentRecord>;
  findByHash(hash: string): Promise<KnowledgeDocumentRecord | null>;
  findById(id: string): Promise<KnowledgeDocumentRecord | null>;
  list(query: KnowledgeListQuery): Promise<KnowledgeListResult>;
  updateStatus(
    id: string,
    status: KnowledgeDocumentStatus,
    patch?: { chunkCount?: number; errorMessage?: string | null },
  ): Promise<KnowledgeDocumentRecord>;
  /**
   * Atomically moves a `pending`/`failed` document to `processing`. Returns
   * false when another run already owns it (#239 concurrent ingestion).
   */
  claimForProcessing(id: string): Promise<boolean>;
  delete(id: string): Promise<boolean>;
  listChunks(
    documentId: string,
  ): Promise<Array<Omit<NewKnowledgeChunk, 'id' | 'embedding'>>>;
  deleteChunks(documentId: string): Promise<void>;
  insertChunks(documentId: string, chunks: NewKnowledgeChunk[]): Promise<void>;
  search(input: {
    embedding: number[];
    subject?: string | null;
    grade?: number | null;
    topK: number;
    minScore: number;
  }): Promise<KnowledgeSearchHit[]>;
}
