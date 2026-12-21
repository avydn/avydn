import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../../common/auth';
import { BillingDomainError } from '../domain/billing.errors';
import { FakePaymentGateway } from '../infrastructure/payment/fake.gateway';
import type {
  PaymentGateway,
  RefundGatewayPaymentInput,
} from '../infrastructure/payment/payment.gateway';
import type { RefundRequestRecord } from '../infrastructure/persistence/billing.repository';
import { InMemoryBillingRepository } from '../testing/in-memory-billing.repository';
import { RequestRefundUseCase } from './request-refund.use-case';
import {
  ApproveRefundUseCase,
  RejectRefundUseCase,
} from './review-refund.use-cases';
import {
  ListMyRefundRequestsUseCase,
  ListRefundRequestsForAdminUseCase,
} from './list-refund-requests.use-cases';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_ID = '44444444-4444-4444-4444-444444444444';
const ADMIN_ID = '99999999-9999-9999-9999-999999999999';
const PAID_AT = new Date('2026-12-01T10:00:00.000Z');

function studentAuth(id = STUDENT_ID): AuthUser {
  return { id, role: 'student', email: 'student@novis.app', status: 'active' };
}

function adminAuth(): AuthUser {
  return {
    id: ADMIN_ID,
    role: 'platform_admin',
    email: null,
    status: 'active',
  };
}

/** Seeds one paid payment + active subscription directly in the repo. */
// eslint-disable-next-line @typescript-eslint/require-await
async function seedPaidPayment(
  repo: InMemoryBillingRepository,
  overrides: { status?: 'pending' | 'paid' | 'failed'; paidAt?: Date } = {},
) {
  const paymentId = randomUUID();
  const subscriptionId = randomUUID();
  const paidAt = overrides.paidAt ?? PAID_AT;
  repo.payments.set(paymentId, {
    id: paymentId,
    payerUserId: STUDENT_ID,
    beneficiaryUserId: STUDENT_ID,
    subscriptionId,
    planCode: 'student_monthly',
    amountToman: 700_000,
    provider: 'fake',
    authority: `fake:${paymentId}`,
    refId: 'REF-123',
    status: overrides.status ?? 'paid',
    rawPayload: null,
    createdAt: paidAt,
    updatedAt: paidAt,
  });
  repo.subscriptions.set(subscriptionId, {
    id: subscriptionId,
    userId: STUDENT_ID,
    planCode: 'student_monthly',
    status: 'active',
    startsAt: paidAt,
    endsAt: new Date(paidAt.getTime() + 30 * 24 * 60 * 60 * 1000),
    provider: 'fake',
    reminderSentForEndsAt: null,
    createdAt: paidAt,
    updatedAt: paidAt,
  });
  return { paymentId, subscriptionId, paidAt };
}

class CountingGateway implements PaymentGateway {
  readonly providerName = 'fake';
  refundCalls: RefundGatewayPaymentInput[] = [];
  failRefund = false;
  private readonly fake = new FakePaymentGateway(
    'http://localhost:3001',
    'api/v1',
  );

  createPayment(input: Parameters<PaymentGateway['createPayment']>[0]) {
    return this.fake.createPayment(input);
  }

  verifyPayment(input: Parameters<PaymentGateway['verifyPayment']>[0]) {
    return this.fake.verifyPayment(input);
  }

  refundPayment(input: RefundGatewayPaymentInput) {
    this.refundCalls.push(input);
    if (this.failRefund) {
      throw new BillingDomainError(
        'GATEWAY_UNAVAILABLE',
        'درگاه پرداخت استرداد را نپذیرفت. لطفاً بعداً تلاش کنید.',
      );
    }
    return this.fake.refundPayment(input);
  }
}

/**
 * Simulates losing the race against another concurrent request for the same
 * payment: the insert hits the partial unique index (#242), and the winning
 * active row becomes visible to the post-error re-query.
 */
class ConcurrentDuplicateRefundRepository extends InMemoryBillingRepository {
  winner: RefundRequestRecord | null = null;

  override createRefundRequest(): Promise<RefundRequestRecord> {
    if (this.winner) {
      this.refundRequests.set(this.winner.id, this.winner);
    }
    const error = new Error(
      'Unique constraint failed on the fields: (`payment_id`)',
    ) as Error & { code: string };
    error.code = 'P2002';
    return Promise.reject(error);
  }
}

function activeRefund(
  paymentId: string,
  subscriptionId: string,
  at: Date,
): RefundRequestRecord {
  return {
    id: randomUUID(),
    paymentId,
    subscriptionId,
    requestedByUserId: STUDENT_ID,
    amountToman: 700_000,
    reason: null,
    status: 'pending_review',
    reviewedByUserId: null,
    reviewedAt: null,
    reviewReason: null,
    gatewayRefundRef: null,
    idempotencyKey: randomUUID(),
    createdAt: at,
    updatedAt: at,
  };
}

function build() {
  const repo = new InMemoryBillingRepository();
  const gateway = new CountingGateway();
  const requestRefund = new RequestRefundUseCase(repo);
  const approveRefund = new ApproveRefundUseCase(repo, gateway);
  const rejectRefund = new RejectRefundUseCase(repo);
  const listMine = new ListMyRefundRequestsUseCase(repo);
  const listAdmin = new ListRefundRequestsForAdminUseCase(repo);
  return {
    repo,
    gateway,
    requestRefund,
    approveRefund,
    rejectRefund,
    listMine,
    listAdmin,
  };
}

describe('Refund use cases (#6)', () => {
  it('creates a pending_review request for an eligible payer payment', async () => {
    const { repo, requestRefund } = build();
    const { paymentId, subscriptionId } = await seedPaidPayment(repo);

    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      reason: 'اشتباه خریدم',
      now: new Date(PAID_AT.getTime() + 2 * 24 * 60 * 60 * 1000),
    });

    expect(refund).toMatchObject({
      paymentId,
      subscriptionId,
      requestedByUserId: STUDENT_ID,
      amountToman: 700_000,
      status: 'pending_review',
      gatewayRefundRef: null,
    });
    expect(refund.idempotencyKey).toBeTruthy();
  });

  it('rejects a request after the 7-day window', async () => {
    const { repo, requestRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);

    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId,
        now: new Date(PAID_AT.getTime() + 8 * 24 * 60 * 60 * 1000),
      }),
    ).rejects.toMatchObject({ code: 'REFUND_NOT_ELIGIBLE' });
    expect(repo.refundRequests.size).toBe(0);
  });

  it('rejects a request when the beneficiary used the service after payment', async () => {
    const { repo, requestRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    repo.postPaymentUse.push({
      beneficiaryUserId: STUDENT_ID,
      at: new Date(PAID_AT.getTime() + 60 * 60 * 1000),
    });

    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId,
        now: new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000),
      }),
    ).rejects.toMatchObject({ code: 'REFUND_NOT_ELIGIBLE' });
  });

  it('rejects unpaid and failed payments', async () => {
    const { repo, requestRefund } = build();
    const pending = await seedPaidPayment(repo, { status: 'pending' });
    const failed = await seedPaidPayment(repo, { status: 'failed' });
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);

    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId: pending.paymentId,
        now,
      }),
    ).rejects.toMatchObject({ code: 'REFUND_NOT_ELIGIBLE' });
    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId: failed.paymentId,
        now,
      }),
    ).rejects.toMatchObject({ code: 'REFUND_NOT_ELIGIBLE' });
  });

  it('forbids a non-payer from requesting a refund', async () => {
    const { repo, requestRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);

    await expect(
      requestRefund.execute(studentAuth(OTHER_ID), {
        paymentId,
        now: new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a duplicate active request but replays the same idempotency key', async () => {
    const { repo, requestRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const key = randomUUID();

    const first = await requestRefund.execute(studentAuth(), {
      paymentId,
      idempotencyKey: key,
      now,
    });
    const replay = await requestRefund.execute(studentAuth(), {
      paymentId,
      idempotencyKey: key,
      now,
    });
    expect(replay.id).toBe(first.id);

    await expect(
      requestRefund.execute(studentAuth(), { paymentId, now }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(repo.refundRequests.size).toBe(1);
  });

  it('maps a concurrent duplicate insert (P2002) to one CONFLICT row (#242)', async () => {
    const repo = new ConcurrentDuplicateRefundRepository();
    const { paymentId, subscriptionId, paidAt } = await seedPaidPayment(repo);
    repo.winner = activeRefund(paymentId, subscriptionId, paidAt);
    const requestRefund = new RequestRefundUseCase(repo);

    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId,
        now: new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000),
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برای این پرداخت درخواست استرداد فعالی وجود دارد.',
    });
    expect(repo.refundRequests.size).toBe(1);
  });

  it('rethrows a non-unique insert error instead of masking it as CONFLICT (#242)', async () => {
    const repo = new InMemoryBillingRepository();
    const { paymentId, subscriptionId, paidAt } = await seedPaidPayment(repo);
    const winner = activeRefund(paymentId, subscriptionId, paidAt);
    jest.spyOn(repo, 'createRefundRequest').mockImplementationOnce(() => {
      // An active row exists by the time the error surfaces, but the failure
      // is not a unique violation: it must not be reported as CONFLICT.
      repo.refundRequests.set(winner.id, winner);
      return Promise.reject(new Error('connection reset'));
    });
    const requestRefund = new RequestRefundUseCase(repo);

    await expect(
      requestRefund.execute(studentAuth(), {
        paymentId,
        now: new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000),
      }),
    ).rejects.toThrow('connection reset');
    expect(repo.refundRequests.size).toBe(1);
  });

  it('allows a new request after the previous one was rejected (#242)', async () => {
    const { repo, requestRefund, rejectRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const first = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });
    await rejectRefund.execute(adminAuth(), first.id, 'دلیل', now);

    const second = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });
    expect(second.id).not.toBe(first.id);
    expect(second.status).toBe('pending_review');
  });

  it('keeps different payments independent (#242)', async () => {
    const { repo, requestRefund } = build();
    const first = await seedPaidPayment(repo);
    const second = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);

    await requestRefund.execute(studentAuth(), {
      paymentId: first.paymentId,
      now,
    });
    const other = await requestRefund.execute(studentAuth(), {
      paymentId: second.paymentId,
      now,
    });
    expect(other.paymentId).toBe(second.paymentId);
    expect(repo.refundRequests.size).toBe(2);
  });

  it('approves: gateway once, Payment=refunded, Subscription=canceled, ref stored', async () => {
    const { repo, gateway, requestRefund, approveRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 2 * 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });

    const approved = await approveRefund.execute(adminAuth(), refund.id, now);
    expect(approved.status).toBe('refunded');
    expect(approved.gatewayRefundRef).toBeTruthy();
    expect(approved.reviewedByUserId).toBe(ADMIN_ID);
    expect(gateway.refundCalls).toHaveLength(1);
    expect(gateway.refundCalls[0]).toMatchObject({
      amountRial: 7_000_000,
      idempotencyKey: refund.idempotencyKey,
    });

    const payment = await repo.findPaymentById(paymentId);
    expect(payment?.status).toBe('refunded');
    const subscription = [...repo.subscriptions.values()][0];
    expect(subscription?.status).toBe('canceled');

    // Idempotent re-approve: no second gateway call.
    const again = await approveRefund.execute(adminAuth(), refund.id, now);
    expect(again.status).toBe('refunded');
    expect(gateway.refundCalls).toHaveLength(1);
  });

  it('forbids non-admin approve/reject/list', async () => {
    const { repo, requestRefund, approveRefund, rejectRefund, listAdmin } =
      build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });

    await expect(
      approveRefund.execute(studentAuth(), refund.id, now),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      rejectRefund.execute(studentAuth(), refund.id, 'دلیل', now),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(listAdmin.execute(studentAuth())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects with a mandatory reason and stores it for the payer', async () => {
    const { repo, requestRefund, rejectRefund, listMine } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });

    await expect(
      rejectRefund.execute(adminAuth(), refund.id, '   ', now),
    ).rejects.toMatchObject({ code: 'VALIDATION' });

    const rejected = await rejectRefund.execute(
      adminAuth(),
      refund.id,
      'استفاده از خدمات مشاهده شد',
      now,
    );
    expect(rejected).toMatchObject({
      status: 'rejected',
      reviewReason: 'استفاده از خدمات مشاهده شد',
    });
    expect((await repo.findPaymentById(paymentId))?.status).toBe('paid');

    const mine = await listMine.execute(studentAuth());
    expect(mine).toHaveLength(1);
    expect(mine[0]?.reviewReason).toBe('استفاده از خدمات مشاهده شد');
  });

  it('gateway failure marks the request failed and leaves Payment unchanged', async () => {
    const { repo, gateway, requestRefund, approveRefund } = build();
    gateway.failRefund = true;
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });

    await expect(
      approveRefund.execute(adminAuth(), refund.id, now),
    ).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });

    const stored = await repo.findRefundRequestById(refund.id);
    expect(stored?.status).toBe('failed');
    expect((await repo.findPaymentById(paymentId))?.status).toBe('paid');
    expect([...repo.subscriptions.values()][0]?.status).toBe('active');
    expect(gateway.refundCalls).toHaveLength(1);
  });

  it('re-checks eligibility at approval time and auto-rejects when use happened since', async () => {
    const { repo, requestRefund, approveRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const requestedAt = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now: requestedAt,
    });
    repo.postPaymentUse.push({
      beneficiaryUserId: STUDENT_ID,
      at: new Date(PAID_AT.getTime() + 2 * 24 * 60 * 60 * 1000),
    });

    await expect(
      approveRefund.execute(
        adminAuth(),
        refund.id,
        new Date(PAID_AT.getTime() + 3 * 24 * 60 * 60 * 1000),
      ),
    ).rejects.toMatchObject({ code: 'REFUND_NOT_ELIGIBLE' });

    const stored = await repo.findRefundRequestById(refund.id);
    expect(stored?.status).toBe('rejected');
    expect(stored?.reviewReason).toBeTruthy();
    expect((await repo.findPaymentById(paymentId))?.status).toBe('paid');
  });

  it('blocks a second request after refund completion (refunded is active)', async () => {
    const { repo, requestRefund, approveRefund } = build();
    const { paymentId } = await seedPaidPayment(repo);
    const now = new Date(PAID_AT.getTime() + 24 * 60 * 60 * 1000);
    const refund = await requestRefund.execute(studentAuth(), {
      paymentId,
      now,
    });
    await approveRefund.execute(adminAuth(), refund.id, now);

    await expect(
      requestRefund.execute(studentAuth(), { paymentId, now }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
