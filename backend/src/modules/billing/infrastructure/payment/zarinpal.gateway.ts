import { Logger } from '@nestjs/common';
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
import { zarinpalApiBase, zarinpalStartPayBase } from './zarinpal.endpoints';

type ZarinpalEnvelope = {
  data?: {
    code?: number | string;
    authority?: string;
    ref_id?: number | string;
    message?: string;
  };
  errors?: { code?: number; message?: string } | unknown[];
};

const REQUEST_TIMEOUT_MS = 15_000;

export class ZarinpalGateway implements PaymentGateway {
  readonly providerName = 'zarinpal';
  private readonly logger = new Logger(ZarinpalGateway.name);

  constructor(
    private readonly merchantId: string,
    private readonly sandbox: boolean,
    // Refund-only personal access token (ZarinPal panel -> active sessions).
    // Optional so checkout keeps working until the merchant enables refunds;
    // refundPayment fails closed with GATEWAY_UNAVAILABLE when it is absent.
    private readonly accessToken: string = '',
  ) {
    if (!merchantId.trim()) {
      throw new Error('ZARINPAL_MERCHANT_ID is required for ZarinpalGateway');
    }
  }

  async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentResult> {
    if (!this.merchantId) {
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'درگاه زرین‌پال پیکربندی نشده است.',
      );
    }

    const payload = {
      merchant_id: this.merchantId,
      amount: input.amountRial,
      callback_url: input.callbackUrl,
      description: input.description,
      metadata: {
        ...(input.email ? { email: input.email } : {}),
        order_id: input.paymentId,
      },
    };

    const body = await this.postJson('/pg/v4/payment/request.json', payload);
    const authority = body.data?.authority;
    const code = body.data?.code;
    if (!authority || code !== 100) {
      this.logger.warn({ body }, 'ZarinPal payment request rejected');
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'درگاه پرداخت درخواست را نپذیرفت. لطفاً بعداً تلاش کنید.',
      );
    }

    return {
      authority,
      paymentUrl: `${this.startPayBase()}/${authority}`,
    };
  }

  async verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<VerifyGatewayPaymentResult> {
    if (!this.merchantId) {
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'درگاه زرین‌پال پیکربندی نشده است.',
      );
    }

    const body = await this.postJson('/pg/v4/payment/verify.json', {
      merchant_id: this.merchantId,
      amount: input.amountRial,
      authority: input.authority,
    });

    const code = body.data?.code;
    const refId = body.data?.ref_id;
    // 100 = verified now; 101 = already verified (idempotent at the gateway)
    if ((code !== 100 && code !== 101) || refId == null) {
      throw new BillingDomainError('PAYMENT_FAILED', 'پرداخت تأیید نشد.');
    }

    return {
      refId: String(refId),
      raw: body,
    };
  }

  /**
   * Full refund of a verified payment via POST /pg/v4/payment/refund.json
   * (docs: https://next.zarinpal.com/paymentGateway/other/#refund).
   * Requires a personal ACCESS_TOKEN issued from the ZarinPal merchant panel;
   * sent as `Authorization: Bearer <token>`. The response `iban` is never
   * stored or logged (financial PII) — only code/ref_id are kept.
   */
  async refundPayment(
    input: RefundGatewayPaymentInput,
  ): Promise<RefundGatewayPaymentResult> {
    const accessToken = this.accessToken.trim();
    if (!accessToken) {
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'مجوز استرداد زرین‌پال پیکربندی نشده است.',
      );
    }
    if (!input.authority.trim() || input.amountRial <= 0) {
      throw new BillingDomainError(
        'VALIDATION',
        'اطلاعات استرداد پرداخت معتبر نیست.',
      );
    }

    const body = await this.postJson(
      '/pg/v4/payment/refund.json',
      {
        merchant_id: this.merchantId,
        authority: input.authority,
      },
      { Authorization: `Bearer ${accessToken}` },
    );

    const code = body.data?.code;
    const refId = body.data?.ref_id;
    if (String(code) !== '100' || refId == null) {
      // No authority/ref/token in the log line — identifiers only where needed.
      this.logger.warn(
        { code: String(code ?? '') },
        'ZarinPal refund rejected',
      );
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'درگاه پرداخت استرداد را نپذیرفت. لطفاً بعداً تلاش کنید.',
      );
    }

    return {
      gatewayRefundRef: String(refId),
      raw: { code: String(code), ref_id: String(refId) },
    };
  }

  private apiBase(): string {
    return zarinpalApiBase(this.sandbox);
  }

  private startPayBase(): string {
    return zarinpalStartPayBase(this.sandbox);
  }

  private async postJson(
    path: string,
    payload: Record<string, unknown>,
    extraHeaders: Record<string, string> = {},
  ): Promise<ZarinpalEnvelope> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${this.apiBase()}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...extraHeaders,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const body = (await response.json()) as ZarinpalEnvelope;
      if (!response.ok && !body.data) {
        throw new BillingDomainError(
          'GATEWAY_UNAVAILABLE',
          'ارتباط با درگاه پرداخت برقرار نشد.',
        );
      }
      return body;
    } catch (error) {
      if (error instanceof BillingDomainError) throw error;
      this.logger.warn(error, 'ZarinPal HTTP request failed');
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'ارتباط با درگاه پرداخت برقرار نشد.',
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
