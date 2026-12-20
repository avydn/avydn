export type ExamErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'EXAM_QUOTA'
  | 'CONFLICT'
  | 'ATTEMPT_SUBMITTED'
  | 'ATTEMPT_EXPIRED';

export class ExamDomainError extends Error {
  constructor(
    readonly code: ExamErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ExamDomainError';
  }
}
