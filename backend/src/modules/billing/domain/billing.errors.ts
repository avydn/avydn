export type BillingErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'PAYMENT_FAILED'
  | 'GATEWAY_UNAVAILABLE'
  | 'SANDBOX_DISABLED'
  | 'EMAIL_NOT_VERIFIED'
  | 'TERMS_NOT_ACCEPTED'
  | 'REFUND_NOT_ELIGIBLE';

export class BillingDomainError extends Error {
  constructor(
    readonly code: BillingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BillingDomainError';
  }
}
