export type IdentityErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_TAKEN'
  | 'WEAK_PASSWORD'
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'INACTIVE_ACCOUNT'
  | 'TOKEN_INVALID'
  | 'TERMS_NOT_ACCEPTED'
  | 'PARENTAL_CONSENT_REQUIRED';

export class IdentityDomainError extends Error {
  constructor(
    readonly code: IdentityErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'IdentityDomainError';
  }
}
