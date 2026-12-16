export class ProfileDomainError extends Error {
  constructor(
    readonly code:
      | 'VALIDATION'
      | 'NOT_FOUND'
      | 'FORBIDDEN'
      | 'CONFLICT'
      | 'INVITE_NOT_FOUND'
      | 'TOO_MANY_ATTEMPTS',
    message: string,
  ) {
    super(message);
    this.name = 'ProfileDomainError';
  }
}
