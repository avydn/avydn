import { SmtpMailer, type SmtpMailerOptions } from './smtp.mailer';

type TransportOptions = {
  host: string;
  port: number;
  tls?: { servername: string };
  connectionTimeout?: number;
  greetingTimeout?: number;
  socketTimeout?: number;
};

const sendMailMock = jest.fn().mockResolvedValue({});

const createTransportMock = jest.fn((options: TransportOptions) => ({
  options,
  sendMail: sendMailMock,
}));

jest.mock('nodemailer', () => ({
  createTransport: (options: TransportOptions) => createTransportMock(options),
}));

const baseOptions: SmtpMailerOptions = {
  host: '185.106.201.62',
  port: 587,
  user: 'user',
  password: 'pass',
  secure: false,
  from: 'Novis <noreply@novis.app>',
};

function resolveOptions(
  overrides: Partial<SmtpMailerOptions> = {},
): TransportOptions {
  createTransportMock.mockClear();
  new SmtpMailer({ ...baseOptions, ...overrides });
  const call = createTransportMock.mock.calls[0];
  return call ? call[0] : { host: '', port: 0 };
}

describe('SmtpMailer TLS servername', () => {
  it('omits the tls block when no servername is configured', () => {
    expect(resolveOptions({ tlsServername: undefined })).not.toHaveProperty(
      'tls',
    );
    expect(resolveOptions({ tlsServername: '' })).not.toHaveProperty('tls');
    expect(resolveOptions({ tlsServername: '   ' })).not.toHaveProperty('tls');
  });

  it('sends the servername so TLS SNI stays valid behind a CDN-proxied host', () => {
    expect(resolveOptions({ tlsServername: 'mail.example.ir' })).toMatchObject({
      host: '185.106.201.62',
      port: 587,
      tls: { servername: 'mail.example.ir' },
    });
  });
});

describe('SmtpMailer network timeouts (#123)', () => {
  beforeEach(() => {
    sendMailMock.mockReset();
    sendMailMock.mockResolvedValue({});
  });

  it('bounds connect, greeting and socket waits by default', () => {
    // Without these nodemailer waits 2 minutes to connect and 10 minutes on a
    // silent socket, pinning the HTTP request that awaits the send.
    expect(resolveOptions()).toMatchObject({
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 60_000,
    });
  });

  it('lets env-driven values override every timeout', () => {
    expect(
      resolveOptions({
        connectionTimeoutMs: 3_000,
        greetingTimeoutMs: 4_000,
        socketTimeoutMs: 5_000,
      }),
    ).toMatchObject({
      connectionTimeout: 3_000,
      greetingTimeout: 4_000,
      socketTimeout: 5_000,
    });
  });

  it('propagates a timeout failure instead of hanging the caller', async () => {
    const timeoutError = Object.assign(new Error('Greeting timeout'), {
      code: 'ETIMEDOUT',
    });
    sendMailMock.mockRejectedValueOnce(timeoutError);
    const mailer = new SmtpMailer(baseOptions);

    await expect(
      mailer.send({
        to: 'student@example.com',
        subject: 'Verify',
        text: 'text',
        html: '<p>text</p>',
      }),
    ).rejects.toMatchObject({ code: 'ETIMEDOUT' });
  });
});
