import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  WorkspaceDomainError,
  type WorkspaceErrorCode,
} from './domain/workspace.errors';

const STATUS_BY_CODE: Record<WorkspaceErrorCode, number> = {
  VALIDATION: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  CONFLICT: HttpStatus.CONFLICT,
};

@Catch(WorkspaceDomainError)
export class WorkspaceExceptionFilter implements ExceptionFilter {
  catch(exception: WorkspaceDomainError, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const status = STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST;
    void reply.status(status).send({
      statusCode: status,
      code: exception.code,
      message: exception.message,
    });
  }
}
