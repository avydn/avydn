import { FREE_PLAN_CODE } from '../../billing/domain/plans';
import type { EntitlementStatus } from '../../billing/domain/billing.types';
import type { AuthUserRole } from '../../../common/auth';

export const FREE_MONTHLY_EXAM_LIMIT = 3;
export const PAID_MONTHLY_EXAM_LIMIT = 20;

const TEHRAN_TZ = 'Asia/Tehran';

/** Calendar month in Asia/Tehran as YYYY-MM. */
export function tehranMonthKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TZ,
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .slice(0, 7);
}

export function roleHasUnlimitedExamQuota(role: AuthUserRole): boolean {
  return (
    role === 'teacher' || role === 'school_admin' || role === 'platform_admin'
  );
}

export function monthlyExamLimitForPlan(planCode: string): number {
  if (planCode === FREE_PLAN_CODE) return FREE_MONTHLY_EXAM_LIMIT;
  return PAID_MONTHLY_EXAM_LIMIT;
}

/**
 * Only an active subscription grants the paid exam quota (#236): an expired
 * entitlement still carries the last plan code, so the plan alone is not
 * enough. Mirrors the daily AI-question limit, which already falls back to
 * free on expiry.
 */
export function examLimitForEntitlement(entitlement: {
  status: EntitlementStatus;
  planCode: string;
}): number {
  return entitlement.status === 'active'
    ? monthlyExamLimitForPlan(entitlement.planCode)
    : FREE_MONTHLY_EXAM_LIMIT;
}

export type ExamQuotaView = {
  month: string;
  used: number;
  limit: number | null;
  unlimited: boolean;
};
