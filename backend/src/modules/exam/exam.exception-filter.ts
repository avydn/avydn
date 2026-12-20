import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { ExamDomainError, type ExamErrorCode } from './domain/exam.errors';

const STATUS_BY_CODE: Record<ExamErrorCode, number> = {
  VALIDATION: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  EXAM_QUOTA: HttpStatus.TOO_MANY_REQUESTS,
  CONFLICT: HttpStatus.CONFLICT,
  ATTEMPT_SUBMITTED: HttpStatus.CONFLICT,
  ATTEMPT_EXPIRED: HttpStatus.CONFLICT,
};

@Catch(ExamDomainError)
export class ExamExceptionFilter implements ExceptionFilter {
  catch(exception: ExamDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
