const mockSentry = {
  init: jest.fn<void, [Record<string, unknown>]>(),
  captureException: jest.fn<void, [unknown]>(),
};

jest.mock('@sentry/node', () => mockSentry, { virtual: true });

import {
  initErrorReporting,
  reportError,
  scrubErrorPayload,
  shouldReportError,
} from './error-report';

describe('error-report (item 11)', () => {
  it('never leaks tokens, cookies, chat text, or upload contents', () => {
    const payload = scrubErrorPayload({
      authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      cookie: 'refresh=secret-value',
      nested: { accessToken: 'abc', chatText: 'سلام، این متن گفتگو است' },
      fileBuffer: 'aGVsbG8tdXBsb2Fk',
      message: 'boom eyJhbGciOiJIUzI1NiJ9.payload.sig happened',
      ok: 'keep-me',
    }) as Record<string, unknown>;

    const blob = JSON.stringify(payload);
    expect(blob).not.toContain('Bearer');
    expect(blob).not.toContain('secret-value');
    expect(blob).not.toContain('سلام، این متن گفتگو است');
    expect(blob).not.toContain('aGVsbG8tdXBsb2Fk');
    expect(blob).not.toMatch(/eyJ[A-Za-z0-9_-]+\./);
    expect(payload.ok).toBe('keep-me');
  });

  it('keeps an error name, status and stack frames but redacts its message', () => {
    const error = Object.assign(new Error('boom chat text'), {
      statusCode: 500,
      code: 'INTERNAL',
    });

    const payload = scrubErrorPayload(error) as Record<string, unknown>;

    expect(payload.name).toBe('Error');
    expect(payload.statusCode).toBe(500);
    expect(payload.code).toBe('INTERNAL');
    expect(payload.message).toBe('[REDACTED]');
    expect(payload.stack).toEqual(expect.any(String));
    expect(JSON.stringify(payload)).not.toContain('chat text');
  });

  it('reports 5xx and LLM/OCR/gateway failures, not 4xx', () => {
    expect(shouldReportError({ statusCode: 500 })).toBe(true);
    expect(shouldReportError({ code: 'LLM_UNAVAILABLE' })).toBe(true);
    expect(shouldReportError({ code: 'OCR_FAILED' })).toBe(true);
    expect(shouldReportError({ code: 'GATEWAY_FAILED' })).toBe(true);
    expect(shouldReportError({ statusCode: 400 })).toBe(false);
    expect(shouldReportError({ statusCode: 429, code: 'RATE_LIMIT' })).toBe(
      false,
    );
  });

  it('reads HttpException-style getStatus() and reports unclassified errors', () => {
    expect(shouldReportError({ getStatus: () => 503 })).toBe(true);
    expect(shouldReportError({ getStatus: () => 404 })).toBe(false);
    expect(shouldReportError(new Error('unexpected'))).toBe(true);
    expect(shouldReportError({ code: 'VALIDATION' })).toBe(false);
  });
});

describe('error-report vendor wiring (#245)', () => {
  beforeEach(() => {
    mockSentry.init.mockClear();
    mockSentry.captureException.mockClear();
  });

  it('initializes the vendor when a DSN is configured', () => {
    expect(
      initErrorReporting({
        dsn: 'https://key@sentry.example/1',
        environment: 'test',
      }),
    ).toBe(true);
    const [initOptions] = mockSentry.init.mock.calls[0];
    expect(initOptions).toEqual(
      expect.objectContaining({
        dsn: 'https://key@sentry.example/1',
        environment: 'test',
      }),
    );
    expect(typeof initOptions.beforeSend).toBe('function');
  });

  it('scrubs the event in beforeSend', () => {
    initErrorReporting({
      dsn: 'https://key@sentry.example/1',
      environment: 'test',
    });
    const config = mockSentry.init.mock.calls[0][0] as {
      beforeSend: (event: unknown) => unknown;
    };

    expect(
      config.beforeSend({
        authorization: 'Bearer token',
        nested: { cookie: 'session' },
        keep: 'ok',
      }),
    ).toEqual({
      authorization: '[REDACTED]',
      nested: { cookie: '[REDACTED]' },
      keep: 'ok',
    });
  });

  it('is a no-op without a DSN', () => {
    expect(initErrorReporting({ dsn: '', environment: 'test' })).toBe(false);
    expect(mockSentry.init).not.toHaveBeenCalled();
  });

  it('captures a 500 with a scrubbed payload', () => {
    const error = Object.assign(
      new Error('boom eyJhbGciOiJIUzI1NiJ9.payload.sig'),
      {
        statusCode: 500,
        authorization: 'Bearer super-secret',
        chatText: 'سلام، این متن گفتگو است',
      },
    );

    reportError(error);

    expect(mockSentry.captureException).toHaveBeenCalledTimes(1);
    const payload = mockSentry.captureException.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    const blob = JSON.stringify(payload);
    expect(payload.statusCode).toBe(500);
    expect(blob).not.toContain('super-secret');
    expect(blob).not.toContain('سلام، این متن گفتگو است');
    expect(blob).not.toMatch(/eyJ[A-Za-z0-9_-]+\./);
  });

  it('never captures 4xx', () => {
    reportError(Object.assign(new Error('bad'), { statusCode: 400 }));
    reportError({ statusCode: 429, code: 'RATE_LIMIT' });

    expect(mockSentry.captureException).not.toHaveBeenCalled();
  });
});
