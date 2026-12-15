import {
  FREE_DAILY_QUESTION_LIMIT,
  PAID_DAILY_QUESTION_LIMIT,
  getPlan,
  listPurchasablePlans,
  tomanToRial,
} from './plans';

describe('plan catalog', () => {
  it('lists only purchasable student plans at PRD prices', () => {
    const plans = listPurchasablePlans();
    expect(plans.map((plan) => plan.code)).toEqual([
      'student_monthly',
      'student_yearly',
    ]);
    expect(getPlan('student_monthly')?.amountToman).toBe(700_000);
    expect(getPlan('student_yearly')?.amountToman).toBe(5_000_000);
    expect(getPlan('free')?.purchasable).toBe(false);
  });

  it('uses 10 daily questions on free and 50 on paid plans', () => {
    expect(getPlan('free')?.dailyQuestionLimit).toBe(FREE_DAILY_QUESTION_LIMIT);
    expect(getPlan('student_monthly')?.dailyQuestionLimit).toBe(
      PAID_DAILY_QUESTION_LIMIT,
    );
    expect(getPlan('student_yearly')?.dailyQuestionLimit).toBe(
      PAID_DAILY_QUESTION_LIMIT,
    );
  });

  it('converts toman to rials for the payment gateway', () => {
    expect(tomanToRial(700_000)).toBe(7_000_000);
  });
});
