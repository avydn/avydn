import { PrismaService } from '../../../../prisma/prisma.service';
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
