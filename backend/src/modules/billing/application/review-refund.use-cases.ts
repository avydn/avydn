import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { BillingDomainError } from '../domain/billing.errors';
import { tomanToRial } from '../domain/plans';
import { evaluateRefundEligibility } from '../domain/refund-eligibility';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
  type RefundRequestRecord,
} from '../infrastructure/persistence/billing.repository';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../infrastructure/payment/payment.gateway';

/**
 * Approval gate (#6): support is the existing `platform_admin` role (there is
 * no separate support role in Novis — see AGENTS.md role list); only that
 * role may review refund requests.
 */
export function assertRefundReviewer(authUser: AuthUser): void {
  if (authUser.role !== 'platform_admin') {
    throw new BillingDomainError(
      'FORBIDDEN',
      'بررسی درخواست‌های استرداد فقط برای مدیر پلتفرم است.',
    );
  }
}

/**
 * Approve: re-check eligibility, atomically claim pending_review ->
 * processing (exactly one caller wins, so the gateway is called at most
 * once), execute the ZarinPal/full-refund gateway call, then finalize.
 * Re-approving an already-refunded request is an idempotent no-op.
 * On gateway failure the request becomes `failed`; Payment/Subscription
 * stay unchanged so support can retry via a new request flow.
 */
@Injectable()
export class ApproveRefundUseCase {
  private readonly logger = new Logger(ApproveRefundUseCase.name);

  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(
    authUser: AuthUser,
    refundRequestId: string,
    now = new Date(),
  ): Promise<RefundRequestRecord> {
    assertRefundReviewer(authUser);

    const request = await this.billing.findRefundRequestById(refundRequestId);
    if (!request) {
      throw new BillingDomainError('NOT_FOUND', 'درخواست استرداد یافت نشد.');
    }
    if (request.status === 'refunded') return request;
    if (request.status === 'processing') {
      throw new BillingDomainError(
        'CONFLICT',
        'استرداد این درخواست در حال انجام است.',
      );
    }
    if (request.status !== 'pending_review') {
      throw new BillingDomainError(
        'CONFLICT',
        'این درخواست استرداد قابل تأیید نیست.',
      );
    }

    const payment = await this.billing.findPaymentById(request.paymentId);
    if (!payment) {
      throw new BillingDomainError('NOT_FOUND', 'پرداخت یافت نشد.');
    }

    // Re-check eligibility at approval time (window + no-use are time/state
    // dependent; the payer may have used the service since requesting).
    const hasUse = await this.billing.hasMeaningfulUseAfterPayment(
      payment.beneficiaryUserId,
      payment.updatedAt,
    );
    const eligibility = evaluateRefundEligibility({
      paymentStatus: payment.status,
      paidAt: payment.updatedAt,
      hasMeaningfulUseAfterPayment: hasUse,
      now,
    });
    if (!eligibility.eligible) {
      await this.billing.rejectRefundRequest({
        refundRequestId: request.id,
        reviewedByUserId: authUser.id,
        reviewReason: eligibility.reasonFa,
        now,
      });
      throw new BillingDomainError('REFUND_NOT_ELIGIBLE', eligibility.reasonFa);
    }

    const claimed = await this.billing.claimRefundForProcessing({
      refundRequestId: request.id,
      reviewedByUserId: authUser.id,
      now,
    });
    if (!claimed) {
      // Lost the race: another reviewer claimed it first.
      const current = await this.billing.findRefundRequestById(request.id);
      if (current?.status === 'refunded') return current;
      throw new BillingDomainError(
        'CONFLICT',
        'استرداد این درخواست در حال انجام است.',
      );
    }

    try {
      const refunded = await this.gateway.refundPayment({
        authority: payment.authority,
        amountRial: tomanToRial(payment.amountToman),
        idempotencyKey: claimed.idempotencyKey,
      });
      return await this.billing.completeRefund({
        refundRequestId: claimed.id,
        gatewayRefundRef: refunded.gatewayRefundRef,
        now,
      });
    } catch (error) {
      await this.billing.failRefundRequest({
        refundRequestId: claimed.id,
        now,
      });
      // Never log payer identity, authority tokens beyond ids, or reasons.
      this.logger.warn(
        { refundRequestId: claimed.id },
        'Refund gateway call failed; request marked failed',
      );
      throw error;
    }
  }
}

/** Reject with a mandatory reason, visible to the payer. */
@Injectable()
export class RejectRefundUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    refundRequestId: string,
    reviewReason: string,
    now = new Date(),
  ): Promise<RefundRequestRecord> {
    assertRefundReviewer(authUser);
    const reason = reviewReason.trim();
    if (!reason) {
      throw new BillingDomainError(
        'VALIDATION',
        'دلیل رد درخواست استرداد الزامی است.',
      );
    }
    const request = await this.billing.findRefundRequestById(refundRequestId);
    if (!request) {
      throw new BillingDomainError('NOT_FOUND', 'درخواست استرداد یافت نشد.');
    }
    const rejected = await this.billing.rejectRefundRequest({
      refundRequestId: request.id,
      reviewedByUserId: authUser.id,
      reviewReason: reason,
      now,
    });
    if (!rejected) {
      throw new BillingDomainError(
        'CONFLICT',
        'این درخواست استرداد قابل رد کردن نیست.',
      );
    }
    return rejected;
  }
}
