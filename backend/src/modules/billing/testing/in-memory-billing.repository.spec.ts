import { InMemoryBillingRepository } from './in-memory-billing.repository';

const PAYMENT_ID = '11111111-1111-1111-1111-111111111111';
const STUDENT_ID = '22222222-2222-2222-2222-222222222222';
const NOW = new Date('2026-12-18T10:00:00.000Z');

async function seedPending(repo: InMemoryBillingRepository): Promise<void> {
  await repo.createPayment({
    id: PAYMENT_ID,
    payerUserId: STUDENT_ID,
    beneficiaryUserId: STUDENT_ID,
    planCode: 'student_monthly',
    amountToman: 700_000,
    provider: 'fake',
    authority: 'fake:authority-1',
  });
}

function completeInput() {
  return {
    paymentId: PAYMENT_ID,
    refId: 'REF-1',
    rawPayload: { ok: true },
    now: NOW,
    periodDays: 30,
    planCode: 'student_monthly',
    provider: 'fake',
  };
}

describe('InMemoryBillingRepository.markPaymentFailed (#113)', () => {
  it('marks a pending payment failed and records the payload', async () => {
    const repo = new InMemoryBillingRepository();
    await seedPending(repo);

    const result = await repo.markPaymentFailed(PAYMENT_ID, {
      reason: 'verify_rejected',
    });

    expect(result.applied).toBe(true);
    expect(result.payment.status).toBe('failed');
    expect(result.payment.rawPayload).toEqual({ reason: 'verify_rejected' });
    expect((await repo.findPaymentById(PAYMENT_ID))?.status).toBe('failed');
  });

  it('never overwrites a paid payment (parity with the Prisma updateMany)', async () => {
    const repo = new InMemoryBillingRepository();
    await seedPending(repo);
    const completed = await repo.completePaidPayment(completeInput());

    const result = await repo.markPaymentFailed(PAYMENT_ID, { reason: 'late' });

    expect(result.applied).toBe(false);
    expect(result.payment.status).toBe('paid');
    const stored = await repo.findPaymentById(PAYMENT_ID);
    expect(stored?.status).toBe('paid');
    expect(stored?.subscriptionId).toBe(completed.subscription.id);
    expect(await repo.findLiveSubscription(STUDENT_ID, NOW)).not.toBeNull();
  });

  it('is a no-op for an already failed payment', async () => {
    const repo = new InMemoryBillingRepository();
    await seedPending(repo);
    await repo.markPaymentFailed(PAYMENT_ID, { reason: 'first' });

    const result = await repo.markPaymentFailed(PAYMENT_ID, {
      reason: 'second',
    });

    expect(result.applied).toBe(false);
    expect(result.payment.status).toBe('failed');
    expect(result.payment.rawPayload).toEqual({ reason: 'first' });
  });

  it('throws for an unknown payment', async () => {
    const repo = new InMemoryBillingRepository();
    await expect(repo.markPaymentFailed(PAYMENT_ID, {})).rejects.toThrow(
      'missing payment',
    );
  });
});
