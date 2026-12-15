import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  KnowledgeDomainError,
  type KnowledgeErrorCode,
} from './domain/knowledge.errors';

const STATUS_BY_CODE: Record<KnowledgeErrorCode, number> = {
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  VALIDATION: HttpStatus.BAD_REQUEST,
  UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  EXTRACTION_FAILED: HttpStatus.BAD_REQUEST,
  CONFLICT: HttpStatus.CONFLICT,
};

@Catch(KnowledgeDomainError)
export class KnowledgeExceptionFilter implements ExceptionFilter {
  catch(exception: KnowledgeDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
