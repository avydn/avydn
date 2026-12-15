import { FakePaymentGateway } from './fake.gateway';
import type { PaymentGateway } from './payment.gateway';
import { ZarinpalGateway } from './zarinpal.gateway';

export type PaymentGatewayConfig = {
  nodeEnv: string;
  provider: string;
  merchantId: string;
  sandbox: boolean;
  apiPublicUrl: string;
  apiPrefix: string;
  /** ZarinPal personal access token for refunds; optional (see gateway). */
  accessToken?: string;
};

export function createPaymentGateway(
  config: PaymentGatewayConfig,
): PaymentGateway {
  const merchantId = config.merchantId.trim();

  if (config.nodeEnv === 'production') {
    if (config.provider !== 'zarinpal' || merchantId.length === 0) {
      throw new Error(
        'Production requires PAYMENT_PROVIDER=zarinpal and ZARINPAL_MERCHANT_ID',
      );
    }
    return new ZarinpalGateway(merchantId, config.sandbox, config.accessToken);
  }

  if (config.provider === 'zarinpal' && merchantId.length > 0) {
    return new ZarinpalGateway(merchantId, config.sandbox, config.accessToken);
  }

  return new FakePaymentGateway(config.apiPublicUrl, config.apiPrefix);
}
