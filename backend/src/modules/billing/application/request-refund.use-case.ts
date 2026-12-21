import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { BillingDomainError } from '../domain/billing.errors';
import { evaluateRefundEligibility } from '../domain/refund-eligibility';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
  type RefundRequestRecord,
} from '../infrastructure/persistence/billing.repository';

export type RequestRefundCommand = {
  paymentId: string;
  reason?: string;
  idempotencyKey?: string;
  now?: Date;
};

/**
 * Prisma unique-constraint violation (P2002), matched structurally so the
 * application layer stays free of Prisma imports.
 */
function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Payer-initiated refund request (#6, Channel A): only the payer of a paid
 * payment may request, only within 7 days of paidAt and with no meaningful
 * use after payment, and only one active/refunded request per payment.
 * Idempotent replay (same idempotencyKey) returns the existing request.
 */
@Injectable()
export class RequestRefundUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    command: RequestRefundCommand,
  ): Promise<RefundRequestRecord> {
    const now = command.now ?? new Date();
    const idempotencyKey = command.idempotencyKey?.trim() || randomUUID();

    const existingByKey =
      await this.billing.findRefundRequestByIdempotencyKey(idempotencyKey);
    if (existingByKey) {
      if (existingByKey.requestedByUserId !== authUser.id) {
        throw new BillingDomainError(
          'FORBIDDEN',
          'دسترسی به این درخواست استرداد مجاز نیست.',
        );
      }
      return existingByKey;
    }

    const payment = await this.billing.findPaymentById(command.paymentId);
    if (!payment) {
      throw new BillingDomainError('NOT_FOUND', 'پرداخت یافت نشد.');
    }
    if (payment.payerUserId !== authUser.id) {
      throw new BillingDomainError(
        'FORBIDDEN',
        'فقط پرداخت‌کننده می‌تواند درخواست استرداد بدهد.',
      );
    }

    const active = await this.billing.findActiveRefundRequestForPayment(
      payment.id,
    );
    if (active) {
      throw new BillingDomainError(
        'CONFLICT',
        'برای این پرداخت درخواست استرداد فعالی وجود دارد.',
      );
    }

    const paidAt = payment.updatedAt;
    const hasUse = await this.billing.hasMeaningfulUseAfterPayment(
      payment.beneficiaryUserId,
      paidAt,
    );
    const eligibility = evaluateRefundEligibility({
      paymentStatus: payment.status,
      paidAt,
      hasMeaningfulUseAfterPayment: hasUse,
      now,
    });
    if (!eligibility.eligible) {
      throw new BillingDomainError('REFUND_NOT_ELIGIBLE', eligibility.reasonFa);
    }

    try {
      return await this.billing.createRefundRequest({
        id: randomUUID(),
        paymentId: payment.id,
        subscriptionId: payment.subscriptionId,
        requestedByUserId: authUser.id,
        amountToman: payment.amountToman,
        reason: command.reason?.trim() ? command.reason.trim() : null,
        idempotencyKey,
      });
    } catch (error) {
      // Only unique violations are races: idempotencyKey replay, or a
      // concurrent request for the same payment losing to the partial unique
      // index refund_requests_active_payment_unique (#242).
      if (!isUniqueConstraintViolation(error)) throw error;
      const raced =
        await this.billing.findRefundRequestByIdempotencyKey(idempotencyKey);
      if (raced && raced.requestedByUserId === authUser.id) return raced;
      const racedActive = await this.billing.findActiveRefundRequestForPayment(
        payment.id,
      );
      if (racedActive) {
        throw new BillingDomainError(
          'CONFLICT',
          'برای این پرداخت درخواست استرداد فعالی وجود دارد.',
        );
      }
      throw error;
    }
  }
}
