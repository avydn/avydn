import { Logger } from '@nestjs/common';
import { ConsoleMailer, redactMailText } from './console.mailer';

describe('redactMailText', () => {
  it('masks the token in a password-reset link but keeps it recognizable', () => {
    const redacted = redactMailText(
      'برای تعیین رمز جدید این پیوند را باز کنید:\nhttps://app.novis.app/reset-password?token=super-secret-token&lang=fa',
    );

    expect(redacted).not.toContain('super-secret-token');
    expect(redacted).toContain('token=<redacted>');
    expect(redacted).toContain('lang=fa');
    expect(redacted).toContain('https://app.novis.app/reset-password');
  });

  it.each([
    'token',
    'access_token',
    'refresh_token',
    'reset_token',
    'verification_token',
    'code',
    'invite_code',
  ])('masks the %s query parameter', (param) => {
    const redacted = redactMailText(
      `https://app.novis.app/action?${param}=secret-value&keep=1`,
    );

    expect(redacted).not.toContain('secret-value');
    expect(redacted).toContain(`${param}=<redacted>`);
    expect(redacted).toContain('keep=1');
  });

  it('masks every token in a poisoned multi-token text', () => {
    const redacted = redactMailText(
      'https://app.novis.app/reset?token=alpha&code=bravo&access_token=charlie&next=keep and &token=delta',
    );

    for (const secret of ['alpha', 'bravo', 'charlie', 'delta']) {
      expect(redacted).not.toContain(secret);
    }
    expect(redacted.match(/<redacted>/g)).toHaveLength(4);
    expect(redacted).toContain('next=keep');
  });

  it('leaves token-free text untouched', () => {
    const text = 'سلام کاربر\nکد ارسال شد.';
    expect(redactMailText(text)).toBe(text);
  });
});

describe('ConsoleMailer', () => {
  afterEach(() => jest.restoreAllMocks());

  it('never logs raw one-time tokens from the mail body', async () => {
    const log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await new ConsoleMailer().send({
      to: 'dev@novis.app',
      subject: 'بازیابی رمز عبور',
      text: 'https://app.novis.app/reset-password?token=raw-secret-token',
      html: '<a href="https://app.novis.app/reset-password?token=raw-secret-token">reset</a>',
    });

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain('raw-secret-token');
    expect(logged).toContain('token=<redacted>');
    expect(logged).toContain('dev@novis.app');
    expect(logged).toContain('بازیابی رمز عبور');
  });
});
