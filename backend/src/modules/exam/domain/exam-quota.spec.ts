import {
  FREE_MONTHLY_EXAM_LIMIT,
  PAID_MONTHLY_EXAM_LIMIT,
  examLimitForEntitlement,
  monthlyExamLimitForPlan,
} from './exam-quota';
import {
  FREE_PLAN_CODE,
  STUDENT_MONTHLY_PLAN_CODE,
} from '../../billing/domain/plans';

describe('monthlyExamLimitForPlan', () => {
  it('gives the free plan the free limit', () => {
    expect(monthlyExamLimitForPlan(FREE_PLAN_CODE)).toBe(
      FREE_MONTHLY_EXAM_LIMIT,
    );
  });

  it('gives paid plans the paid limit', () => {
    expect(monthlyExamLimitForPlan(STUDENT_MONTHLY_PLAN_CODE)).toBe(
      PAID_MONTHLY_EXAM_LIMIT,
    );
  });
});

describe('examLimitForEntitlement (#236)', () => {
  it('keeps the paid limit while the subscription is active', () => {
    expect(
      examLimitForEntitlement({
        status: 'active',
        planCode: STUDENT_MONTHLY_PLAN_CODE,
      }),
    ).toBe(PAID_MONTHLY_EXAM_LIMIT);
  });

  it('falls back to the free limit once the subscription expired', () => {
    expect(
      examLimitForEntitlement({
        status: 'expired',
        planCode: STUDENT_MONTHLY_PLAN_CODE,
      }),
    ).toBe(FREE_MONTHLY_EXAM_LIMIT);
  });

  it('uses the free limit for a free entitlement', () => {
    expect(
      examLimitForEntitlement({ status: 'free', planCode: FREE_PLAN_CODE }),
    ).toBe(FREE_MONTHLY_EXAM_LIMIT);
  });
});
