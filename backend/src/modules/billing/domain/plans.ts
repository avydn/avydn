import { BillingDomainError } from './billing.errors';

export const FREE_PLAN_CODE = 'free';
export const STUDENT_MONTHLY_PLAN_CODE = 'student_monthly';
export const STUDENT_YEARLY_PLAN_CODE = 'student_yearly';

export const FREE_DAILY_QUESTION_LIMIT = 10;
export const PAID_DAILY_QUESTION_LIMIT = 50;

export type PlanInterval = 'monthly' | 'yearly';

export type PlanDefinition = {
  code: string;
  nameFa: string;
  interval: PlanInterval | null;
  amountToman: number;
  periodDays: number;
  dailyQuestionLimit: number;
  purchasable: boolean;
};

export const PLANS: Record<string, PlanDefinition> = {
  [FREE_PLAN_CODE]: {
    code: FREE_PLAN_CODE,
    nameFa: 'پلن رایگان',
    interval: null,
    amountToman: 0,
    periodDays: 0,
    dailyQuestionLimit: FREE_DAILY_QUESTION_LIMIT,
    purchasable: false,
  },
  [STUDENT_MONTHLY_PLAN_CODE]: {
    code: STUDENT_MONTHLY_PLAN_CODE,
    nameFa: 'پلن دانش‌آموز ماهانه',
    interval: 'monthly',
    amountToman: 700_000,
    periodDays: 30,
    dailyQuestionLimit: PAID_DAILY_QUESTION_LIMIT,
    purchasable: true,
  },
  [STUDENT_YEARLY_PLAN_CODE]: {
    code: STUDENT_YEARLY_PLAN_CODE,
    nameFa: 'پلن دانش‌آموز سالانه',
    interval: 'yearly',
    amountToman: 5_000_000,
    periodDays: 365,
    dailyQuestionLimit: PAID_DAILY_QUESTION_LIMIT,
    purchasable: true,
  },
};

export function getPlan(code: string): PlanDefinition | undefined {
  return PLANS[code];
}

export function listPurchasablePlans(): PlanDefinition[] {
  return Object.values(PLANS).filter((plan) => plan.purchasable);
}

export function requirePurchasablePlan(code: string): PlanDefinition {
  const plan = getPlan(code);
  if (!plan?.purchasable) {
    throw new BillingDomainError('VALIDATION', 'پلن قابل خرید نیست.');
  }
  return plan;
}

export function tomanToRial(toman: number): number {
  return toman * 10;
}
