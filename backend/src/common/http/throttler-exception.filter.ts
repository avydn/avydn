import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { RATE_LIMIT_CODE, RATE_LIMIT_MESSAGE } from './rate-limit';

@Catch(ThrottlerException)
export class ThrottlerExceptionFilter implements ExceptionFilter {
  catch(exception: ThrottlerException, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const message = exception.message || RATE_LIMIT_MESSAGE;
    void reply.status(HttpStatus.TOO_MANY_REQUESTS).send({
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      code: RATE_LIMIT_CODE,
      message,
    });
  }
}
