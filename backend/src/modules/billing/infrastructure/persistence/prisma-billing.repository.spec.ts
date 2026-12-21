import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { addCalendarDays } from '../../domain/subscription-period';
import type { PaymentStatus } from './billing.repository';
import { PrismaBillingRepository } from './prisma-billing.repository';

const PAYMENT_ID = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-12-18T10:00:00.000Z');

function paymentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PAYMENT_ID,
    payerUserId: '22222222-2222-2222-2222-222222222222',
    beneficiaryUserId: '33333333-3333-3333-3333-333333333333',
    subscriptionId: null,
    planCode: 'student_monthly',
    amountToman: 700_000,
    provider: 'fake',
    authority: 'fake:authority-1',
    refId: null,
    status: 'pending' as PaymentStatus,
    rawPayload: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeRepo(input: {
  count: number;
  current: ReturnType<typeof paymentRow> | null;
}) {
  const updateMany = jest.fn().mockResolvedValue({ count: input.count });
  const update = jest.fn();
  const findUnique = jest.fn().mockResolvedValue(input.current);
  const prisma = { payment: { updateMany, update, findUnique } };
  const repo = new PrismaBillingRepository(prisma as unknown as PrismaService);
  return { repo, updateMany, update };
}

describe('PrismaBillingRepository.markPaymentFailed (#113)', () => {
  it('transitions only a pending payment and reports applied', async () => {
    const failed = paymentRow({
      status: 'failed',
      rawPayload: { reason: 'verify_rejected' },
    });
    const { repo, updateMany, update } = makeRepo({
      count: 1,
      current: failed,
    });

    const result = await repo.markPaymentFailed(PAYMENT_ID, {
      reason: 'verify_rejected',
    });

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: PAYMENT_ID, status: 'pending' },
      data: {
        status: 'failed',
        rawPayload: { reason: 'verify_rejected' },
      },
    });
    expect(update).not.toHaveBeenCalled();
    expect(result.applied).toBe(true);
    expect(result.payment.status).toBe('failed');
  });

  it('never overwrites a paid payment and reports not applied', async () => {
    const paid = paymentRow({ status: 'paid', refId: 'REF-1' });
    const { repo, updateMany, update } = makeRepo({ count: 0, current: paid });

    const result = await repo.markPaymentFailed(PAYMENT_ID, {
      reason: 'late',
    });

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PAYMENT_ID, status: 'pending' },
      }),
    );
    expect(update).not.toHaveBeenCalled();
    expect(result.applied).toBe(false);
    expect(result.payment.status).toBe('paid');
  });

  it('throws when the payment does not exist', async () => {
    const { repo } = makeRepo({ count: 0, current: null });
    await expect(repo.markPaymentFailed(PAYMENT_ID, {})).rejects.toThrow(
      'Payment missing',
    );
  });
});

// --- #228: concurrent completion for one beneficiary -------------------------

const DAY_MS = 24 * 60 * 60 * 1000;

type SubscriptionRowDouble = {
  id: string;
  userId: string;
  planCode: string;
  status: 'active' | 'canceled' | 'expired' | 'pending';
  startsAt: Date;
  endsAt: Date;
  provider: string;
  reminderSentForEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type PaymentRowDouble = {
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
  rawPayload: unknown;
  createdAt: Date;
  updatedAt: Date;
};

type PendingWrites = {
  payments: Map<string, PaymentRowDouble>;
  subscriptions: Map<string, SubscriptionRowDouble>;
};

type SubscriptionWhere = {
  userId?: string;
  status?: string;
  endsAt?: { gt?: Date };
};

type BillingTxDouble = {
  holdsLock: boolean;
  release: () => void;
  payment: {
    findUnique: (args: {
      where: { id: string };
    }) => Promise<PaymentRowDouble | null>;
    updateMany: (args: {
      where: { id: string; status: PaymentStatus };
      data: Partial<PaymentRowDouble>;
    }) => Promise<{ count: number }>;
    update: (args: {
      where: { id: string };
      data: Partial<PaymentRowDouble>;
    }) => Promise<PaymentRowDouble>;
  };
  subscription: {
    findFirst: (args: {
      where: SubscriptionWhere;
      orderBy?: { endsAt?: 'asc' | 'desc' };
    }) => Promise<SubscriptionRowDouble | null>;
    findUnique: (args: {
      where: { id: string };
    }) => Promise<SubscriptionRowDouble | null>;
    update: (args: {
      where: { id: string };
      data: Partial<SubscriptionRowDouble>;
    }) => Promise<SubscriptionRowDouble>;
    updateMany: (args: {
      where: SubscriptionWhere;
      data: Partial<SubscriptionRowDouble>;
    }) => Promise<{ count: number }>;
    create: (args: {
      data: Omit<
        SubscriptionRowDouble,
        'id' | 'reminderSentForEndsAt' | 'createdAt' | 'updatedAt'
      >;
    }) => Promise<SubscriptionRowDouble>;
  };
  $executeRaw: (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<number>;
};

/**
 * Deterministic #228 double: it models committed rows, per-transaction writes
 * and the transaction-scoped advisory lock. When `gateReads` is on, a
 * transaction that holds no lock pauses right after reading the subscription
 * (the exact findFirst/updateMany boundary from the issue); once both racing
 * transactions have read, the test releases them one by one. With the lock the
 * second transaction never reaches that read before the first commits, so the
 * gate is never hit.
 */
class InterleavingBillingDouble {
  readonly payments = new Map<string, PaymentRowDouble>();
  readonly subscriptions = new Map<string, SubscriptionRowDouble>();
  gateReads = false;

  private tails = new Map<string, Promise<void>>();
  private readWaiters: Array<() => void> = [];
  private notifyTwoReads!: () => void;
  readonly twoReadsInterleaved = new Promise<void>((resolve) => {
    this.notifyTwoReads = resolve;
  });
  private sequence = 0;

  seedPendingPayment(input: {
    id: string;
    beneficiaryUserId: string;
    authority: string;
  }): void {
    this.payments.set(input.id, {
      id: input.id,
      payerUserId: input.beneficiaryUserId,
      beneficiaryUserId: input.beneficiaryUserId,
      subscriptionId: null,
      planCode: 'student_monthly',
      amountToman: 700_000,
      provider: 'fake',
      authority: input.authority,
      refId: null,
      status: 'pending',
      rawPayload: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  }

  seedSubscription(input: {
    userId: string;
    endsAt: Date;
    status?: SubscriptionRowDouble['status'];
  }): SubscriptionRowDouble {
    const row: SubscriptionRowDouble = {
      id: `seed-${++this.sequence}`,
      userId: input.userId,
      planCode: 'student_monthly',
      status: input.status ?? 'active',
      startsAt: new Date(input.endsAt.getTime() - 30 * DAY_MS),
      endsAt: input.endsAt,
      provider: 'fake',
      reminderSentForEndsAt: null,
      createdAt: input.endsAt,
      updatedAt: input.endsAt,
    };
    this.subscriptions.set(row.id, row);
    return row;
  }

  /** Releases the oldest transaction paused at the subscription read. */
  releaseRead(): void {
    this.readWaiters.shift()?.();
  }

  prisma(): PrismaService {
    return {
      $transaction: <T>(fn: (tx: BillingTxDouble) => Promise<T>) =>
        this.run(fn),
    } as unknown as PrismaService;
  }

  private async run<T>(fn: (tx: BillingTxDouble) => Promise<T>): Promise<T> {
    const pending: PendingWrites = {
      payments: new Map(),
      subscriptions: new Map(),
    };
    const tx = this.makeTx(pending);
    try {
      const result = await fn(tx);
      for (const [id, row] of pending.payments) this.payments.set(id, row);
      for (const [id, row] of pending.subscriptions) {
        this.subscriptions.set(id, row);
      }
      return result;
    } finally {
      tx.release();
    }
  }

  private async acquire(key: string): Promise<() => void> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.tails.set(
      key,
      previous.then(() => held),
    );
    await previous;
    return release;
  }

  private async gateRead(): Promise<void> {
    await new Promise<void>((release) => {
      this.readWaiters.push(release);
      if (this.readWaiters.length === 2) this.notifyTwoReads();
    });
  }

  private makeTx(pending: PendingWrites): BillingTxDouble {
    let release: (() => void) | null = null;
    const tx: BillingTxDouble = {
      holdsLock: false,
      release: () => release?.(),
      payment: {
        findUnique: ({ where }) =>
          Promise.resolve(this.findPayment(where.id, pending.payments)),
        updateMany: ({ where, data }) => {
          const row = this.findPayment(where.id, pending.payments);
          if (!row || row.status !== where.status) {
            return Promise.resolve({ count: 0 });
          }
          pending.payments.set(row.id, {
            ...row,
            ...data,
            updatedAt: new Date(),
          });
          return Promise.resolve({ count: 1 });
        },
        update: ({ where, data }) => {
          const row = this.findPayment(where.id, pending.payments);
          if (!row) throw new Error('missing payment');
          const next = { ...row, ...data, updatedAt: new Date() };
          pending.payments.set(next.id, next);
          return Promise.resolve({ ...next });
        },
      },
      subscription: {
        findFirst: async ({ where, orderBy }) => {
          // Snapshot now: a later commit must not change this transaction's
          // already-read result (READ COMMITTED per statement).
          const snapshot = this.findSubscription(
            where,
            pending.subscriptions,
            orderBy,
          );
          if (this.gateReads && !tx.holdsLock) await this.gateRead();
          return snapshot;
        },
        findUnique: ({ where }) => {
          const row =
            pending.subscriptions.get(where.id) ??
            this.subscriptions.get(where.id);
          return Promise.resolve(row ? { ...row } : null);
        },
        update: ({ where, data }) => {
          const row =
            pending.subscriptions.get(where.id) ??
            this.subscriptions.get(where.id);
          if (!row) throw new Error('missing subscription');
          const next = { ...row, ...data, updatedAt: new Date() };
          pending.subscriptions.set(next.id, next);
          return Promise.resolve({ ...next });
        },
        updateMany: ({ where, data }) => {
          const matches = this.allSubscriptions(pending.subscriptions).filter(
            (row) => row.userId === where.userId && row.status === where.status,
          );
          for (const row of matches) {
            pending.subscriptions.set(row.id, {
              ...row,
              ...data,
              updatedAt: new Date(),
            });
          }
          return Promise.resolve({ count: matches.length });
        },
        create: ({ data }) => {
          const active = this.allSubscriptions(pending.subscriptions).find(
            (row) => row.userId === data.userId && row.status === 'active',
          );
          if (active) {
            throw new PrismaClientKnownRequestError(
              'Unique constraint failed on the fields: (`user_id`)',
              {
                code: 'P2002',
                clientVersion: '7.10.1',
                meta: { target: ['user_id'] },
              },
            );
          }
          const row: SubscriptionRowDouble = {
            ...data,
            id: `sub-${++this.sequence}`,
            reminderSentForEndsAt: null,
            createdAt: data.startsAt,
            updatedAt: data.startsAt,
          };
          pending.subscriptions.set(row.id, row);
          return Promise.resolve({ ...row });
        },
      },
      $executeRaw: async (_strings, ...values) => {
        const userId = String(values[values.length - 1]);
        release = await this.acquire(userId);
        tx.holdsLock = true;
        return 1;
      },
    };
    return tx;
  }

  private allSubscriptions(
    pending: Map<string, SubscriptionRowDouble>,
  ): SubscriptionRowDouble[] {
    const merged = new Map(this.subscriptions);
    for (const [id, row] of pending) merged.set(id, row);
    return [...merged.values()];
  }

  private findSubscription(
    where: SubscriptionWhere,
    pending: Map<string, SubscriptionRowDouble>,
    orderBy?: { endsAt?: 'asc' | 'desc' },
  ): SubscriptionRowDouble | null {
    const rows = this.allSubscriptions(pending)
      .filter((row) => {
        if (where.userId !== undefined && row.userId !== where.userId) {
          return false;
        }
        if (where.status !== undefined && row.status !== where.status) {
          return false;
        }
        if (
          where.endsAt?.gt &&
          row.endsAt.getTime() <= where.endsAt.gt.getTime()
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        orderBy?.endsAt === 'desc'
          ? b.endsAt.getTime() - a.endsAt.getTime()
          : a.endsAt.getTime() - b.endsAt.getTime(),
      );
    return rows[0] ? { ...rows[0] } : null;
  }

  private findPayment(
    id: string,
    pending: Map<string, PaymentRowDouble>,
  ): PaymentRowDouble | null {
    const row = pending.get(id) ?? this.payments.get(id);
    return row ? { ...row } : null;
  }
}

describe('PrismaBillingRepository completePaidPayment concurrency (#228)', () => {
  const STUDENT = '33333333-3333-3333-3333-333333333333';
  const PAYMENT_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const PAYMENT_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  function completeInput(paymentId: string, refId: string) {
    return {
      paymentId,
      refId,
      rawPayload: { ok: true },
      now: NOW,
      periodDays: 30,
      planCode: 'student_monthly',
      provider: 'fake',
    };
  }

  function seedTwoPayments(db: InterleavingBillingDouble): void {
    db.seedPendingPayment({
      id: PAYMENT_A,
      beneficiaryUserId: STUDENT,
      authority: 'fake:authority-a',
    });
    db.seedPendingPayment({
      id: PAYMENT_B,
      beneficiaryUserId: STUDENT,
      authority: 'fake:authority-b',
    });
  }

  function activeSubscriptions(
    db: InterleavingBillingDouble,
  ): SubscriptionRowDouble[] {
    return [...db.subscriptions.values()].filter(
      (row) => row.userId === STUDENT && row.status === 'active',
    );
  }

  it('keeps both paid periods when two completions interleave at the subscription read', async () => {
    const db = new InterleavingBillingDouble();
    db.gateReads = true;
    seedTwoPayments(db);
    const repo = new PrismaBillingRepository(db.prisma());

    const a = repo.completePaidPayment(completeInput(PAYMENT_A, 'REF-A'));
    const b = repo.completePaidPayment(completeInput(PAYMENT_B, 'REF-B'));

    const mode = await Promise.race([
      db.twoReadsInterleaved.then(() => 'interleaved' as const),
      Promise.all([a, b]).then(() => 'serialized' as const),
    ]);

    if (mode === 'interleaved') {
      db.releaseRead();
      await a;
      db.releaseRead();
      await b;
    } else {
      await a;
      await b;
    }

    const active = activeSubscriptions(db);
    expect(active).toHaveLength(1);
    // Both 30-day periods, none discarded.
    expect(active[0].endsAt.getTime()).toBe(addCalendarDays(NOW, 60).getTime());
    expect(db.payments.get(PAYMENT_A)).toMatchObject({
      status: 'paid',
      subscriptionId: active[0].id,
    });
    expect(db.payments.get(PAYMENT_B)).toMatchObject({
      status: 'paid',
      subscriptionId: active[0].id,
    });
  });

  it('still extends one subscription for sequential completions', async () => {
    const db = new InterleavingBillingDouble();
    seedTwoPayments(db);
    const repo = new PrismaBillingRepository(db.prisma());

    const first = await repo.completePaidPayment(
      completeInput(PAYMENT_A, 'REF-A'),
    );
    const second = await repo.completePaidPayment(
      completeInput(PAYMENT_B, 'REF-B'),
    );

    expect(second.subscription.id).toBe(first.subscription.id);
    expect(second.subscription.endsAt.getTime()).toBe(
      addCalendarDays(NOW, 60).getTime(),
    );
    expect(activeSubscriptions(db)).toHaveLength(1);
  });

  it('expires a stale active row before creating a new subscription', async () => {
    const db = new InterleavingBillingDouble();
    const stale = db.seedSubscription({
      userId: STUDENT,
      endsAt: new Date(NOW.getTime() - DAY_MS),
    });
    db.seedPendingPayment({
      id: PAYMENT_A,
      beneficiaryUserId: STUDENT,
      authority: 'fake:authority-a',
    });
    const repo = new PrismaBillingRepository(db.prisma());

    const result = await repo.completePaidPayment(
      completeInput(PAYMENT_A, 'REF-A'),
    );

    expect(db.subscriptions.get(stale.id)?.status).toBe('expired');
    expect(result.subscription.id).not.toBe(stale.id);
    expect(result.subscription.endsAt.getTime()).toBe(
      addCalendarDays(NOW, 30).getTime(),
    );
    expect(activeSubscriptions(db)).toHaveLength(1);
  });
});
