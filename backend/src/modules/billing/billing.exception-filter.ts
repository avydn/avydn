import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  BillingDomainError,
  type BillingErrorCode,
} from './domain/billing.errors';

const STATUS_BY_CODE: Record<BillingErrorCode, number> = {
  VALIDATION: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  CONFLICT: HttpStatus.CONFLICT,
  PAYMENT_FAILED: HttpStatus.PAYMENT_REQUIRED,
  GATEWAY_UNAVAILABLE: HttpStatus.BAD_GATEWAY,
  SANDBOX_DISABLED: HttpStatus.NOT_FOUND,
  EMAIL_NOT_VERIFIED: HttpStatus.FORBIDDEN,
  TERMS_NOT_ACCEPTED: HttpStatus.FORBIDDEN,
  REFUND_NOT_ELIGIBLE: HttpStatus.BAD_REQUEST,
};

@Catch(BillingDomainError)
export class BillingExceptionFilter implements ExceptionFilter {
  catch(exception: BillingDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
