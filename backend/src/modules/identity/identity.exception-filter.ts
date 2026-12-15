import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  IdentityDomainError,
  type IdentityErrorCode,
} from './domain/identity.errors';

const STATUS_BY_CODE: Record<IdentityErrorCode, number> = {
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  EMAIL_TAKEN: HttpStatus.CONFLICT,
  WEAK_PASSWORD: HttpStatus.BAD_REQUEST,
  VALIDATION: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  INACTIVE_ACCOUNT: HttpStatus.FORBIDDEN,
  TOKEN_INVALID: HttpStatus.BAD_REQUEST,
  TERMS_NOT_ACCEPTED: HttpStatus.FORBIDDEN,
  PARENTAL_CONSENT_REQUIRED: HttpStatus.FORBIDDEN,
};

@Catch(IdentityDomainError)
export class IdentityExceptionFilter implements ExceptionFilter {
  catch(exception: IdentityDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
