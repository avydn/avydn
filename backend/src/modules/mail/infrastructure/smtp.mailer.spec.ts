import { SmtpMailer } from './smtp.mailer';

type TransportOptions = {
  host: string;
  port: number;
  tls?: { servername: string };
};

const createTransportMock = jest.fn((options: TransportOptions) => ({
  options,
  sendMail: jest.fn().mockResolvedValue({}),
}));

jest.mock('nodemailer', () => ({
  createTransport: (options: TransportOptions) => createTransportMock(options),
}));

function resolveOptions(servername: string | undefined): TransportOptions {
  createTransportMock.mockClear();
  new SmtpMailer({
    host: '185.106.201.62',
    port: 587,
    user: 'user',
    password: 'pass',
    secure: false,
    from: 'Novis <noreply@novis.app>',
    tlsServername: servername,
  });
  const call = createTransportMock.mock.calls[0];
  return call ? call[0] : { host: '', port: 0 };
}

describe('SmtpMailer TLS servername', () => {
  it('omits the tls block when no servername is configured', () => {
    expect(resolveOptions(undefined)).not.toHaveProperty('tls');
    expect(resolveOptions('')).not.toHaveProperty('tls');
    expect(resolveOptions('   ')).not.toHaveProperty('tls');
  });

  it('sends the servername so TLS SNI stays valid behind a CDN-proxied host', () => {
    expect(resolveOptions('mail.example.ir')).toMatchObject({
      host: '185.106.201.62',
      port: 587,
      tls: { servername: 'mail.example.ir' },
    });
  });
});
