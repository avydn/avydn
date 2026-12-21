import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { reportError } from '../logging/error-report';
import { ReportErrorExceptionFilter } from './report-error.filter';

jest.mock('../logging/error-report', () => ({
  ...jest.requireActual<Record<string, unknown>>('../logging/error-report'),
  reportError: jest.fn(),
}));

describe('ReportErrorExceptionFilter (#245)', () => {
  const reportErrorMock = reportError as jest.MockedFunction<
    typeof reportError
  >;
  const response = {};
  const adapter = {
    isHeadersSent: jest.fn(() => false),
    reply: jest.fn(),
    end: jest.fn(),
  };
  const host = {
    getArgByIndex: (index: number) => (index === 1 ? response : undefined),
  } as unknown as ArgumentsHost;

  const createFilter = () =>
    new ReportErrorExceptionFilter({
      httpAdapter: adapter,
    } as unknown as HttpAdapterHost);

  beforeEach(() => {
    jest.clearAllMocks();
    adapter.isHeadersSent.mockReturnValue(false);
  });

  beforeAll(() => {
    // BaseExceptionFilter logs unclassified errors; the default response is
    // already asserted through the adapter mock.
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('reports a 500 and still renders the default error response', () => {
    const exception = new InternalServerErrorException('boom');

    createFilter().catch(exception, host);

    expect(reportErrorMock).toHaveBeenCalledTimes(1);
    expect(reportErrorMock).toHaveBeenCalledWith(exception);
    expect(adapter.reply).toHaveBeenCalledWith(
      response,
      expect.anything(),
      500,
    );
  });

  it('never reports a 4xx', () => {
    createFilter().catch(new BadRequestException('bad input'), host);

    expect(reportErrorMock).not.toHaveBeenCalled();
    expect(adapter.reply).toHaveBeenCalledWith(
      response,
      expect.anything(),
      400,
    );
  });

  it('never reports a 429', () => {
    createFilter().catch(
      new HttpException('rate limited', HttpStatus.TOO_MANY_REQUESTS),
      host,
    );

    expect(reportErrorMock).not.toHaveBeenCalled();
    expect(adapter.reply).toHaveBeenCalledWith(
      response,
      expect.anything(),
      429,
    );
  });

  it('reports domain-server error codes even without an HTTP status', () => {
    const exception = Object.assign(new Error('llm down'), {
      code: 'LLM_UNAVAILABLE',
    });

    createFilter().catch(exception, host);

    expect(reportErrorMock).toHaveBeenCalledWith(exception);
    expect(adapter.reply).toHaveBeenCalledWith(
      response,
      expect.anything(),
      500,
    );
  });

  it('reports an unclassified error, which surfaces as a 500', () => {
    const exception = new Error('unexpected');

    createFilter().catch(exception, host);

    expect(reportErrorMock).toHaveBeenCalledWith(exception);
    expect(adapter.reply).toHaveBeenCalledWith(
      response,
      expect.anything(),
      500,
    );
  });
});
