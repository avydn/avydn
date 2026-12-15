export type KnowledgeErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'UNAVAILABLE'
  | 'EXTRACTION_FAILED'
  | 'CONFLICT';

export class KnowledgeDomainError extends Error {
  constructor(
    readonly code: KnowledgeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'KnowledgeDomainError';
  }
}
