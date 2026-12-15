export type AiTutorErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'EMPTY'
  | 'DAILY_LIMIT'
  | 'LLM_UNAVAILABLE'
  | 'STORAGE_UNAVAILABLE';

export class AiTutorDomainError extends Error {
  constructor(
    readonly code: AiTutorErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AiTutorDomainError';
  }
}
