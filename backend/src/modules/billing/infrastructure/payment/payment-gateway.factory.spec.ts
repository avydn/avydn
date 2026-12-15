import { FakePaymentGateway } from './fake.gateway';
import { createPaymentGateway } from './payment-gateway.factory';
import { ZarinpalGateway } from './zarinpal.gateway';

const base = {
  merchantId: '',
  sandbox: true,
  apiPublicUrl: 'http://localhost:3001',
  apiPrefix: 'api/v1',
};

describe('createPaymentGateway', () => {
  it('uses the fake gateway in development when no merchant is set', () => {
    const gateway = createPaymentGateway({
      ...base,
      nodeEnv: 'development',
      provider: 'fake',
    });
    expect(gateway).toBeInstanceOf(FakePaymentGateway);
    expect(gateway.providerName).toBe('fake');
  });

  it('uses ZarinPal when a merchant id is provided', () => {
    const gateway = createPaymentGateway({
      ...base,
      nodeEnv: 'development',
      provider: 'zarinpal',
      merchantId: 'merchant-id-value',
      sandbox: true,
    });
    expect(gateway).toBeInstanceOf(ZarinpalGateway);
    expect(gateway.providerName).toBe('zarinpal');
  });

  it('refuses to boot production on the fake gateway', () => {
    expect(() =>
      createPaymentGateway({
        ...base,
        nodeEnv: 'production',
        provider: 'fake',
      }),
    ).toThrow(/PAYMENT_PROVIDER=zarinpal/);
  });

  it('uses live ZarinPal in production', () => {
    const gateway = createPaymentGateway({
      ...base,
      nodeEnv: 'production',
      provider: 'zarinpal',
      merchantId: 'merchant-id-value',
      sandbox: false,
    });
    expect(gateway).toBeInstanceOf(ZarinpalGateway);
  });
});
