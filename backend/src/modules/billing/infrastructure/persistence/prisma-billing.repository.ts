import { Injectable } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { extendSubscriptionEnd } from '../../domain/subscription-period';
import type {
  BillingRepository,
  CompletePaidPaymentInput,
  CompletePaidPaymentResult,
  CreatePaymentInput,
  PaymentRecord,
  PaymentStatus,
  SubscriptionRecord,
  SubscriptionStatus,
} from './billing.repository';

type BillingTx = {
  payment: PrismaService['payment'];
  subscription: PrismaService['subscription'];
};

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
  ): Promise<PaymentRecord> {
    const row = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'failed',
        rawPayload: rawPayload as Prisma.InputJsonValue,
      },
    });
    return this.mapPayment(row);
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

  private async activateOrExtend(
    tx: BillingTx,
    userId: string,
    input: CompletePaidPaymentInput,
  ): Promise<SubscriptionRecord> {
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
