export type MediaErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'STORAGE_UNAVAILABLE';

export class MediaDomainError extends Error {
  constructor(
    readonly code: MediaErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MediaDomainError';
  }
}
