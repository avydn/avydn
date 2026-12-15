import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  AiTutorDomainError,
  type AiTutorErrorCode,
} from './domain/ai-tutor.errors';

const STATUS_BY_CODE: Record<AiTutorErrorCode, number> = {
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  VALIDATION: HttpStatus.BAD_REQUEST,
  EMPTY: HttpStatus.BAD_REQUEST,
  DAILY_LIMIT: HttpStatus.TOO_MANY_REQUESTS,
  LLM_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  STORAGE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

@Catch(AiTutorDomainError)
export class AiTutorExceptionFilter implements ExceptionFilter {
  catch(exception: AiTutorDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
