import { Injectable } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { extendSubscriptionEnd } from '../../domain/subscription-period';
import type {
  BillingRepository,
  CompletePaidPaymentInput,
  CompletePaidPaymentResult,
  CompleteRefundInput,
  CreatePaymentInput,
  CreateRefundRequestInput,
  MarkPaymentFailedResult,
  PaymentRecord,
  PaymentStatus,
  RefundRequestRecord,
  RefundRequestStatus,
  SubscriptionRecord,
  SubscriptionStatus,
} from './billing.repository';

type BillingTx = {
  payment: PrismaService['payment'];
  subscription: PrismaService['subscription'];
  refundRequest: PrismaService['refundRequest'];
  $executeRaw: Prisma.TransactionClient['$executeRaw'];
};

/**
 * Transaction-scoped advisory lock key, namespaced so it cannot collide with
 * other advisory-lock users in the database. Two concurrent completions for
 * the same beneficiary serialize on this key (#228).
 */
const SUBSCRIPTION_LOCK_NAMESPACE = 'billing-subscription';

const ACTIVE_REFUND_STATUSES: RefundRequestStatus[] = [
  'pending_review',
  'approved',
  'processing',
  'refunded',
];

type PaymentRow = {
  id: string;
  payerUserId: string;
  beneficiaryUserId: string;
  subscriptionId: string | null;
  planCode: string;
  amountToman: number;
  provider: string;
  authority: string;
  refId: string | null;
  status: PaymentStatus;
  rawPayload: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
};

type RefundRequestRow = {
  id: string;
  paymentId: string;
  subscriptionId: string | null;
  requestedByUserId: string;
  amountToman: number;
  reason: string | null;
  status: RefundRequestStatus;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  reviewReason: string | null;
  gatewayRefundRef: string | null;
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
};

type SubscriptionRow = {
  id: string;
  userId: string;
  planCode: string;
  status: SubscriptionStatus;
  startsAt: Date;
  endsAt: Date;
  provider: string;
  reminderSentForEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class PrismaBillingRepository implements BillingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createPayment(input: CreatePaymentInput): Promise<PaymentRecord> {
    const row = await this.prisma.payment.create({
      data: {
        id: input.id,
        payerUserId: input.payerUserId,
        beneficiaryUserId: input.beneficiaryUserId,
        planCode: input.planCode,
        amountToman: input.amountToman,
        provider: input.provider,
        authority: input.authority,
        status: 'pending',
      },
    });
    return this.mapPayment(row);
  }

  async findPaymentById(id: string): Promise<PaymentRecord | null> {
    const row = await this.prisma.payment.findUnique({ where: { id } });
    return row ? this.mapPayment(row) : null;
  }

  async findPaymentByAuthority(
    authority: string,
  ): Promise<PaymentRecord | null> {
    const row = await this.prisma.payment.findUnique({ where: { authority } });
    return row ? this.mapPayment(row) : null;
  }

  async findLatestPaidForBeneficiary(
    beneficiaryUserId: string,
  ): Promise<PaymentRecord | null> {
    const row = await this.prisma.payment.findFirst({
      where: { beneficiaryUserId, status: 'paid' },
      orderBy: { updatedAt: 'desc' },
    });
    return row ? this.mapPayment(row) : null;
  }

  async findLatestPaidByPayer(
    payerUserId: string,
  ): Promise<PaymentRecord | null> {
    const row = await this.prisma.payment.findFirst({
      where: { payerUserId, status: 'paid' },
      orderBy: { updatedAt: 'desc' },
    });
    return row ? this.mapPayment(row) : null;
  }

  async findLiveSubscription(
    userId: string,
    now: Date,
  ): Promise<SubscriptionRecord | null> {
    const row = await this.prisma.subscription.findFirst({
      where: {
        userId,
        status: 'active',
        endsAt: { gt: now },
      },
      orderBy: { endsAt: 'desc' },
    });
    return row ? this.mapSubscription(row) : null;
  }

  async findLatestSubscription(
    userId: string,
  ): Promise<SubscriptionRecord | null> {
    const row = await this.prisma.subscription.findFirst({
      where: { userId },
      orderBy: { endsAt: 'desc' },
    });
    return row ? this.mapSubscription(row) : null;
  }

  async completePaidPayment(
    input: CompletePaidPaymentInput,
  ): Promise<CompletePaidPaymentResult> {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: input.paymentId },
      });
      if (!payment) {
        throw new Error('Payment missing inside complete transaction');
      }

      if (payment.status === 'paid') {
        const existing = payment.subscriptionId
          ? await tx.subscription.findUnique({
              where: { id: payment.subscriptionId },
            })
          : await tx.subscription.findFirst({
              where: { userId: payment.beneficiaryUserId, status: 'active' },
              orderBy: { endsAt: 'desc' },
            });
        if (!existing) {
          throw new Error('Paid payment has no subscription');
        }
        return {
          alreadyProcessed: true,
          payment: this.mapPayment(payment),
          subscription: this.mapSubscription(existing),
        };
      }

      const claimed = await tx.payment.updateMany({
        where: { id: input.paymentId, status: 'pending' },
        data: {
          status: 'paid',
          refId: input.refId,
          rawPayload: input.rawPayload as Prisma.InputJsonValue,
        },
      });

      if (claimed.count === 0) {
        const current = await tx.payment.findUnique({
          where: { id: input.paymentId },
        });
        if (current?.status === 'paid') {
          const existing = current.subscriptionId
            ? await tx.subscription.findUnique({
                where: { id: current.subscriptionId },
              })
            : await tx.subscription.findFirst({
                where: {
                  userId: current.beneficiaryUserId,
                  status: 'active',
                },
                orderBy: { endsAt: 'desc' },
              });
          if (!existing) {
            throw new Error('Paid payment has no subscription');
          }
          return {
            alreadyProcessed: true,
            payment: this.mapPayment(current),
            subscription: this.mapSubscription(existing),
          };
        }
        throw new Error('Payment could not be marked paid');
      }

      const subscription = await this.activateOrExtend(
        tx,
        payment.beneficiaryUserId,
        input,
      );

      const updatedPayment = await tx.payment.update({
        where: { id: input.paymentId },
        data: { subscriptionId: subscription.id },
      });

      return {
        alreadyProcessed: false,
        payment: this.mapPayment(updatedPayment),
        subscription,
      };
    });
  }

  async markPaymentFailed(
    paymentId: string,
    rawPayload: unknown,
  ): Promise<MarkPaymentFailedResult> {
    // Conditional claim: a paid/refunded payment is terminal and must never be
    // downgraded by a late failure callback (#113).
    const claimed = await this.prisma.payment.updateMany({
      where: { id: paymentId, status: 'pending' },
      data: {
        status: 'failed',
        rawPayload: rawPayload as Prisma.InputJsonValue,
      },
    });
    const row = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!row) {
      throw new Error('Payment missing after failed transition');
    }
    return { applied: claimed.count > 0, payment: this.mapPayment(row) };
  }

  async listLiveSubscriptionsEndingSoon(
    now: Date,
    until: Date,
  ): Promise<SubscriptionRecord[]> {
    const rows = await this.prisma.subscription.findMany({
      where: {
        status: 'active',
        endsAt: { gt: now, lte: until },
      },
    });
    return rows.map((row) => this.mapSubscription(row));
  }

  async markExpiryReminderSent(
    subscriptionId: string,
    endsAt: Date,
  ): Promise<void> {
    await this.prisma.subscription.update({
      where: { id: subscriptionId },
      data: { reminderSentForEndsAt: endsAt },
    });
  }

  async createRefundRequest(
    input: CreateRefundRequestInput,
  ): Promise<RefundRequestRecord> {
    const row = await this.prisma.refundRequest.create({
      data: {
        id: input.id,
        paymentId: input.paymentId,
        subscriptionId: input.subscriptionId,
        requestedByUserId: input.requestedByUserId,
        amountToman: input.amountToman,
        reason: input.reason,
        status: 'pending_review',
        idempotencyKey: input.idempotencyKey,
      },
    });
    return this.mapRefundRequest(row);
  }

  async findRefundRequestById(id: string): Promise<RefundRequestRecord | null> {
    const row = await this.prisma.refundRequest.findUnique({ where: { id } });
    return row ? this.mapRefundRequest(row) : null;
  }

  async findRefundRequestByIdempotencyKey(
    key: string,
  ): Promise<RefundRequestRecord | null> {
    const row = await this.prisma.refundRequest.findUnique({
      where: { idempotencyKey: key },
    });
    return row ? this.mapRefundRequest(row) : null;
  }

  async findActiveRefundRequestForPayment(
    paymentId: string,
  ): Promise<RefundRequestRecord | null> {
    const row = await this.prisma.refundRequest.findFirst({
      where: { paymentId, status: { in: ACTIVE_REFUND_STATUSES } },
      orderBy: { createdAt: 'desc' },
    });
    return row ? this.mapRefundRequest(row) : null;
  }

  async listRefundRequestsForPayer(
    payerUserId: string,
  ): Promise<RefundRequestRecord[]> {
    const rows = await this.prisma.refundRequest.findMany({
      where: { requestedByUserId: payerUserId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.mapRefundRequest(row));
  }

  async listRefundRequests(): Promise<RefundRequestRecord[]> {
    const rows = await this.prisma.refundRequest.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.mapRefundRequest(row));
  }

  async claimRefundForProcessing(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    now: Date;
  }): Promise<RefundRequestRecord | null> {
    const claimed = await this.prisma.refundRequest.updateMany({
      where: { id: input.refundRequestId, status: 'pending_review' },
      data: {
        status: 'processing',
        reviewedByUserId: input.reviewedByUserId,
        reviewedAt: input.now,
      },
    });
    if (claimed.count === 0) return null;
    return this.findRefundRequestById(input.refundRequestId);
  }

  async rejectRefundRequest(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    reviewReason: string;
    now: Date;
  }): Promise<RefundRequestRecord | null> {
    const rejected = await this.prisma.refundRequest.updateMany({
      where: { id: input.refundRequestId, status: 'pending_review' },
      data: {
        status: 'rejected',
        reviewedByUserId: input.reviewedByUserId,
        reviewedAt: input.now,
        reviewReason: input.reviewReason,
      },
    });
    if (rejected.count === 0) return null;
    return this.findRefundRequestById(input.refundRequestId);
  }

  async completeRefund(
    input: CompleteRefundInput,
  ): Promise<RefundRequestRecord> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refundRequest.updateMany({
        where: { id: input.refundRequestId, status: 'processing' },
        data: {
          status: 'refunded',
          gatewayRefundRef: input.gatewayRefundRef,
        },
      });
      if (claimed.count === 0) {
        throw new Error('Refund request could not be completed');
      }
      const refund = await tx.refundRequest.findUnique({
        where: { id: input.refundRequestId },
      });
      if (!refund) throw new Error('Refund request missing in transaction');

      await tx.payment.updateMany({
        where: { id: refund.paymentId, status: 'paid' },
        data: { status: 'refunded' },
      });
      if (refund.subscriptionId) {
        await tx.subscription.updateMany({
          where: { id: refund.subscriptionId, status: 'active' },
          data: { status: 'canceled' },
        });
      }
      return this.mapRefundRequest(refund);
    });
  }

  async failRefundRequest(input: {
    refundRequestId: string;
    now: Date;
  }): Promise<RefundRequestRecord> {
    const row = await this.prisma.refundRequest.update({
      where: { id: input.refundRequestId },
      data: { status: 'failed' },
    });
    return this.mapRefundRequest(row);
  }

  async hasMeaningfulUseAfterPayment(
    beneficiaryUserId: string,
    since: Date,
  ): Promise<boolean> {
    const [message, quota, attempt, session] = await Promise.all([
      this.prisma.message.findFirst({
        where: {
          role: 'user',
          createdAt: { gt: since },
          conversation: { studentId: beneficiaryUserId },
        },
        select: { id: true },
      }),
      // updatedAt is bumped only when a question is consumed (upsert).
      this.prisma.usageQuota.findFirst({
        where: {
          userId: beneficiaryUserId,
          aiQuestionsUsed: { gt: 0 },
          updatedAt: { gt: since },
        },
        select: { userId: true },
      }),
      this.prisma.examAttempt.findFirst({
        where: { studentId: beneficiaryUserId, createdAt: { gt: since } },
        select: { id: true },
      }),
      this.prisma.studySession.findFirst({
        where: { studentId: beneficiaryUserId, startedAt: { gt: since } },
        select: { id: true },
      }),
    ]);
    return Boolean(message || quota || attempt || session);
  }

  private async activateOrExtend(
    tx: BillingTx,
    userId: string,
    input: CompletePaidPaymentInput,
  ): Promise<SubscriptionRecord> {
    // Serialize the activate/extend decision per beneficiary (#228). Without
    // it, tx B can read "no live subscription", then tx A creates one and
    // commits, and B's updateMany expires A's fresh row before creating its
    // own - silently dropping A's paid period. The lock is released with the
    // transaction, and the following read (READ COMMITTED) sees A's commit.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtext(${SUBSCRIPTION_LOCK_NAMESPACE}),
        hashtext(${userId})
      )
    `;

    const live = await tx.subscription.findFirst({
      where: {
        userId,
        status: 'active',
        endsAt: { gt: input.now },
      },
      orderBy: { endsAt: 'desc' },
    });

    if (live) {
      const updated = await tx.subscription.update({
        where: { id: live.id },
        data: {
          planCode: input.planCode,
          provider: input.provider,
          endsAt: extendSubscriptionEnd(
            input.now,
            live.endsAt,
            input.periodDays,
          ),
          reminderSentForEndsAt: null,
        },
      });
      return this.mapSubscription(updated);
    }

    await tx.subscription.updateMany({
      where: { userId, status: 'active' },
      data: { status: 'expired' },
    });

    try {
      const created = await tx.subscription.create({
        data: {
          userId,
          planCode: input.planCode,
          status: 'active',
          startsAt: input.now,
          endsAt: extendSubscriptionEnd(input.now, null, input.periodDays),
          provider: input.provider,
        },
      });
      return this.mapSubscription(created);
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await tx.subscription.findFirst({
          where: { userId, status: 'active' },
          orderBy: { endsAt: 'desc' },
        });
        if (existing) {
          const updated = await tx.subscription.update({
            where: { id: existing.id },
            data: {
              planCode: input.planCode,
              provider: input.provider,
              endsAt: extendSubscriptionEnd(
                input.now,
                existing.endsAt,
                input.periodDays,
              ),
              reminderSentForEndsAt: null,
            },
          });
          return this.mapSubscription(updated);
        }
      }
      throw error;
    }
  }

  private mapRefundRequest(row: RefundRequestRow): RefundRequestRecord {
    return { ...row };
  }

  private mapPayment(row: PaymentRow): PaymentRecord {
    return {
      id: row.id,
      payerUserId: row.payerUserId,
      beneficiaryUserId: row.beneficiaryUserId,
      subscriptionId: row.subscriptionId,
      planCode: row.planCode,
      amountToman: row.amountToman,
      provider: row.provider,
      authority: row.authority,
      refId: row.refId,
      status: row.status,
      rawPayload: row.rawPayload,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private mapSubscription(row: SubscriptionRow): SubscriptionRecord {
    return {
      id: row.id,
      userId: row.userId,
      planCode: row.planCode,
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      provider: row.provider,
      reminderSentForEndsAt: row.reminderSentForEndsAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
