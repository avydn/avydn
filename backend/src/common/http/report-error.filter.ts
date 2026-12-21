import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { reportError, shouldReportError } from '../logging/error-report';

/**
 * Last-resort global filter (#245): forwards 5xx / domain-server failures to
 * the error-reporting vendor (best-effort and PII-scrubbed) and then lets Nest
 * render its default response. 4xx never reaches the vendor because
 * shouldReportError() rejects anything below 500.
 *
 * Global filters are evaluated in reverse registration order, so this one is
 * registered first in AppModule to run after the specific 429/403 filters.
 */
@Catch()
export class ReportErrorExceptionFilter extends BaseExceptionFilter {
  constructor(httpAdapterHost: HttpAdapterHost) {
    super(httpAdapterHost.httpAdapter);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    if (shouldReportError(exception)) {
      reportError(exception);
    }
    super.catch(exception, host);
  }
}
