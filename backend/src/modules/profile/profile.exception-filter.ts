import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { ProfileDomainError } from './domain/profile.errors';

@Catch(ProfileDomainError)
export class ProfileExceptionFilter implements ExceptionFilter {
  catch(exception: ProfileDomainError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<FastifyReply>();
    const httpError = this.toHttpException(exception);
    const status = httpError.getStatus();
    const body = httpError.getResponse();

    void response
      .status(status)
      .send(
        typeof body === 'string'
          ? { statusCode: status, message: body, code: exception.code }
          : { ...body, code: exception.code },
      );
  }

  private toHttpException(error: ProfileDomainError) {
    switch (error.code) {
      case 'NOT_FOUND':
      case 'INVITE_NOT_FOUND':
        return new NotFoundException(error.message);
      case 'FORBIDDEN':
        return new ForbiddenException(error.message);
      case 'TOO_MANY_ATTEMPTS':
        return new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS);
      case 'CONFLICT':
        return new ConflictException(error.message);
      case 'VALIDATION':
      default:
        return new BadRequestException(error.message);
    }
  }
}
