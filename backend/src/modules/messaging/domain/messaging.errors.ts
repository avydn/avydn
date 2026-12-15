export type MessagingErrorCode =
  'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION' | 'UNAVAILABLE';

export class MessagingDomainError extends Error {
  constructor(
    readonly code: MessagingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MessagingDomainError';
  }
}
