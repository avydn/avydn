import { BillingDomainError } from '../../domain/billing.errors';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentResult,
  PaymentGateway,
  RefundGatewayPaymentInput,
  RefundGatewayPaymentResult,
  VerifyGatewayPaymentInput,
  VerifyGatewayPaymentResult,
} from './payment.gateway';

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

/** Local gateway so checkout works without a ZarinPal merchant. */
export class FakePaymentGateway implements PaymentGateway {
  readonly providerName = 'fake';

  constructor(
    private readonly apiPublicUrl: string,
    private readonly apiPrefix: string,
  ) {}

  createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentResult> {
    const authority = `fake:${input.paymentId}`;
    return Promise.resolve({
      authority,
      paymentUrl: joinUrl(
        this.apiPublicUrl,
        `${this.apiPrefix}/billing/sandbox/complete`,
      ),
    });
  }

  verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<VerifyGatewayPaymentResult> {
    if (!input.authority.startsWith('fake:')) {
      throw new BillingDomainError(
        'PAYMENT_FAILED',
        'پرداخت آزمایشی معتبر نیست.',
      );
    }
    return Promise.resolve({
      refId: `REF-${input.authority.replace(/[^a-z0-9]/gi, '').slice(0, 12)}`,
      raw: {
        fake: true,
        authority: input.authority,
        amountRial: input.amountRial,
      },
    });
  }

  refundPayment(
    input: RefundGatewayPaymentInput,
  ): Promise<RefundGatewayPaymentResult> {
    if (!input.authority.startsWith('fake:')) {
      throw new BillingDomainError(
        'PAYMENT_FAILED',
        'استرداد آزمایشی معتبر نیست.',
      );
    }
    const suffix = input.authority.replace(/[^a-z0-9]/gi, '').slice(0, 12);
    return Promise.resolve({
      gatewayRefundRef: `FAKE-REFUND-${suffix}`,
      raw: {
        fake: true,
        authority: input.authority,
        amountRial: input.amountRial,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }
}
