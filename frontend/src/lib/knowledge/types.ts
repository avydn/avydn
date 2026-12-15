export type KnowledgeStatus = "pending" | "processing" | "ready" | "failed";
export type KnowledgeSourceType =
  | "textbook"
  | "question_bank"
  | "note"
  | "past_exam";

export type KnowledgeDocument = {
  id: string;
  title: string;
  subject: string;
  grade: number | null;
  track: string | null;
  sourceType: KnowledgeSourceType;
  status: KnowledgeStatus;
  chunkCount: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeList = {
  items: KnowledgeDocument[];
  total: number;
  page: number;
  pageSize: number;
};

export type KnowledgeCitation = {
  documentId: string;
  title: string;
  page: number | null;
  score: number;
};

export type KnowledgeSearchResult = {
  citations: KnowledgeCitation[];
  contents: string[];
  disabled: boolean;
};

export type CreateKnowledgeTextInput = {
  title: string;
  subject: string;
  grade?: number;
  track?: string;
  content: string;
  sourceType?: KnowledgeSourceType;
};

export type KnowledgeQuery = {
  subject?: string;
  grade?: number;
  status?: KnowledgeStatus;
  page?: number;
  pageSize?: number;
};

export class KnowledgeError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "KnowledgeError";
    this.code = code;
  }
}
