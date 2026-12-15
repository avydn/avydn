import { zarinpalApiBase, zarinpalStartPayBase } from './zarinpal.endpoints';
import { ZarinpalGateway } from './zarinpal.gateway';

describe('ZarinPal endpoints', () => {
  it('points sandbox and production to different hosts', () => {
    expect(zarinpalApiBase(true)).toBe('https://sandbox.zarinpal.com');
    expect(zarinpalApiBase(false)).toBe('https://api.zarinpal.com');
    expect(zarinpalStartPayBase(true)).toBe(
      'https://sandbox.zarinpal.com/pg/StartPay',
    );
    expect(zarinpalStartPayBase(false)).toBe(
      'https://www.zarinpal.com/pg/StartPay',
    );
  });
});

describe('ZarinpalGateway', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('creates a production StartPay URL after a successful request', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { code: 100, authority: 'A1'.padEnd(36, '0') },
        }),
    }) as typeof fetch;

    const gateway = new ZarinpalGateway('merchant-id-value', false);
    const created = await gateway.createPayment({
      amountRial: 7_000_000,
      description: 'test',
      callbackUrl: 'https://api.novis.app/api/v1/billing/callback/zarinpal',
      paymentId: '11111111-1111-1111-1111-111111111111',
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.zarinpal.com/pg/v4/payment/request.json',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(created.paymentUrl).toBe(
      `https://www.zarinpal.com/pg/StartPay/${'A1'.padEnd(36, '0')}`,
    );
  });

  it('verifies against the production API', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { code: 100, ref_id: 98765 } }),
    }) as typeof fetch;

    const gateway = new ZarinpalGateway('merchant-id-value', false);
    const verified = await gateway.verifyPayment({
      authority: 'A1'.padEnd(36, '0'),
      amountRial: 7_000_000,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.zarinpal.com/pg/v4/payment/verify.json',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(verified.refId).toBe('98765');
  });

  it('refunds via POST /pg/v4/payment/refund.json with the bearer access token', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            code: 100,
            message: 'Success',
            ref_id: 467,
            session: 210705608,
            iban: 'IR040560931670002384374001',
          },
        }),
    }) as typeof fetch;

    const gateway = new ZarinpalGateway(
      'merchant-id-value',
      false,
      'access-token-value',
    );
    const authority = 'A1'.padEnd(36, '0');
    const refunded = await gateway.refundPayment({
      authority,
      amountRial: 7_000_000,
      idempotencyKey: 'refund-key-1',
    });

    const fetchMock = global.fetch as unknown as {
      mock: { calls: Array<[string, RequestInit]> };
    };
    expect(fetchMock.mock.calls).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.zarinpal.com/pg/v4/payment/refund.json');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer access-token-value',
    );
    expect(init.body).toBe(
      JSON.stringify({
        merchant_id: 'merchant-id-value',
        authority,
      }),
    );
    expect(refunded.gatewayRefundRef).toBe('467');
    // IBAN (financial PII) must never be persisted in the stored raw payload.
    expect(JSON.stringify(refunded.raw)).not.toContain('IR0405609');
  });

  it('fails closed when no refund access token is configured', async () => {
    global.fetch = jest.fn();
    const gateway = new ZarinpalGateway('merchant-id-value', false);
    await expect(
      gateway.refundPayment({
        authority: 'A1'.padEnd(36, '0'),
        amountRial: 7_000_000,
        idempotencyKey: 'refund-key-1',
      }),
    ).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('treats a non-100 refund code as gateway failure', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { code: -9, message: 'invalid authority' },
          errors: [],
        }),
    }) as typeof fetch;

    const gateway = new ZarinpalGateway(
      'merchant-id-value',
      false,
      'access-token-value',
    );
    await expect(
      gateway.refundPayment({
        authority: 'A1'.padEnd(36, '0'),
        amountRial: 7_000_000,
        idempotencyKey: 'refund-key-1',
      }),
    ).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
  });
});
