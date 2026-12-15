import { scrubErrorPayload, shouldReportError } from './error-report';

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
});
