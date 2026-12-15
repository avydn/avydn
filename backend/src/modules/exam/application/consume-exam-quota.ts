import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { BillingFacade } from '../../billing/application/billing.facade';
import {
  monthlyExamLimitForPlan,
  roleHasUnlimitedExamQuota,
  tehranMonthKey,
  type ExamQuotaView,
} from '../domain/exam-quota';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_QUOTA_REPOSITORY,
  type ExamQuotaRepository,
} from '../infrastructure/persistence/exam.repository';

@Injectable()
export class ConsumeExamQuotaUseCase {
  constructor(
    @Inject(EXAM_QUOTA_REPOSITORY)
    private readonly quotas: ExamQuotaRepository,
    private readonly billing: BillingFacade,
  ) {}

  async getView(authUser: AuthUser, now = new Date()): Promise<ExamQuotaView> {
    const month = tehranMonthKey(now);
    if (roleHasUnlimitedExamQuota(authUser.role)) {
      return { month, used: 0, limit: null, unlimited: true };
    }

    const entitlement = await this.billing.getEntitlement(authUser.id);
    const limit = monthlyExamLimitForPlan(entitlement.planCode);
    const row = await this.quotas.get(authUser.id, month);
    return {
      month,
      used: row?.examsCreated ?? 0,
      limit,
      unlimited: false,
    };
  }

  async consume(authUser: AuthUser, now = new Date()): Promise<ExamQuotaView> {
    const month = tehranMonthKey(now);
    if (roleHasUnlimitedExamQuota(authUser.role)) {
      return { month, used: 0, limit: null, unlimited: true };
    }

    const entitlement = await this.billing.getEntitlement(authUser.id);
    const limit = monthlyExamLimitForPlan(entitlement.planCode);
    const current = await this.quotas.get(authUser.id, month);
    const used = current?.examsCreated ?? 0;
    if (used >= limit) {
      throw new ExamDomainError(
        'EXAM_QUOTA',
        `سقف ساخت آزمون این ماه (${limit} آزمون) تمام شده است.`,
      );
    }

    const next = await this.quotas.upsertAndIncrement(
      authUser.id,
      month,
      limit,
    );
    if (next.examsCreated > limit) {
      throw new ExamDomainError(
        'EXAM_QUOTA',
        `سقف ساخت آزمون این ماه (${limit} آزمون) تمام شده است.`,
      );
    }

    return {
      month,
      used: next.examsCreated,
      limit,
      unlimited: false,
    };
  }
}
