import type { AuthUser } from '../../../common/auth';
import type { BillingEntitlement } from '../../billing/domain/billing.types';
import {
  FREE_PLAN_CODE,
  STUDENT_MONTHLY_PLAN_CODE,
} from '../../billing/domain/plans';
import { ConsumeExamQuotaUseCase } from './consume-exam-quota';
import {
  FREE_MONTHLY_EXAM_LIMIT,
  PAID_MONTHLY_EXAM_LIMIT,
} from '../domain/exam-quota';
import { InMemoryExamQuotaRepository } from '../testing/in-memory-exam.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';

function studentAuth(): AuthUser {
  return {
    id: STUDENT_ID,
    role: 'student',
    email: 'student@novis.app',
    status: 'active',
  };
}

function teacherAuth(): AuthUser {
  return {
    id: TEACHER_ID,
    role: 'teacher',
    email: 'teacher@novis.app',
    status: 'active',
  };
}

function entitlement(
  status: BillingEntitlement['status'],
  planCode: string,
): BillingEntitlement {
  return {
    beneficiaryUserId: STUDENT_ID,
    planCode,
    status,
    startsAt: null,
    endsAt: null,
    dailyQuestionLimit: 10,
    provider: null,
    expiringSoon: false,
  };
}

function billingReturning(value: BillingEntitlement) {
  return {
    getEntitlement: jest.fn(() => Promise.resolve(value)),
  };
}

describe('ConsumeExamQuotaUseCase entitlement limits (#236)', () => {
  it('keeps the paid limit for an active paid subscription', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      billingReturning(
        entitlement('active', STUDENT_MONTHLY_PLAN_CODE),
      ) as never,
    );

    const view = await quota.getView(studentAuth());
    expect(view.limit).toBe(PAID_MONTHLY_EXAM_LIMIT);
    expect(view.unlimited).toBe(false);
  });

  it('drops an expired paid subscription to the free limit in getView', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      billingReturning(
        entitlement('expired', STUDENT_MONTHLY_PLAN_CODE),
      ) as never,
    );

    const view = await quota.getView(studentAuth());
    expect(view.limit).toBe(FREE_MONTHLY_EXAM_LIMIT);
  });

  it('uses the free limit when there is no subscription', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      billingReturning(entitlement('free', FREE_PLAN_CODE)) as never,
    );

    const view = await quota.getView(studentAuth());
    expect(view.limit).toBe(FREE_MONTHLY_EXAM_LIMIT);
  });

  it('blocks an expired paid subscription after the free limit in consume', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      billingReturning(
        entitlement('expired', STUDENT_MONTHLY_PLAN_CODE),
      ) as never,
    );

    for (let i = 0; i < FREE_MONTHLY_EXAM_LIMIT; i += 1) {
      await quota.consume(studentAuth());
    }
    await expect(quota.consume(studentAuth())).rejects.toMatchObject({
      code: 'EXAM_QUOTA',
    });
  });

  it('allows more than the free limit for an active paid subscription in consume', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      billingReturning(
        entitlement('active', STUDENT_MONTHLY_PLAN_CODE),
      ) as never,
    );

    for (let i = 0; i < FREE_MONTHLY_EXAM_LIMIT; i += 1) {
      await quota.consume(studentAuth());
    }
    const view = await quota.consume(studentAuth());
    expect(view.limit).toBe(PAID_MONTHLY_EXAM_LIMIT);
    expect(view.used).toBe(FREE_MONTHLY_EXAM_LIMIT + 1);
  });

  it('keeps staff roles unlimited without asking billing', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const billing = {
      getEntitlement: jest.fn(),
    };
    const quota = new ConsumeExamQuotaUseCase(quotas, billing as never);

    const view = await quota.getView(teacherAuth());
    expect(view).toMatchObject({ limit: null, unlimited: true });
    expect(billing.getEntitlement).not.toHaveBeenCalled();
  });
});
