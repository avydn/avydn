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

  // Atomic claim (#133): the repository decides under a row lock, so there is
  // no post-increment check that could leave a consumed unit behind.
  async consume(authUser: AuthUser, now = new Date()): Promise<ExamQuotaView> {
    const month = tehranMonthKey(now);
    if (roleHasUnlimitedExamQuota(authUser.role)) {
      return { month, used: 0, limit: null, unlimited: true };
    }

    const entitlement = await this.billing.getEntitlement(authUser.id);
    const limit = monthlyExamLimitForPlan(entitlement.planCode);
    const claimed = await this.quotas.tryConsume(authUser.id, month, limit);
    if (!claimed) {
      throw new ExamDomainError(
        'EXAM_QUOTA',
        `سقف ساخت آزمون این ماه (${limit} آزمون) تمام شده است.`,
      );
    }

    return {
      month,
      used: claimed.examsCreated,
      limit,
      unlimited: false,
    };
  }

  async release(authUser: AuthUser, now = new Date()): Promise<void> {
    if (roleHasUnlimitedExamQuota(authUser.role)) return;
    await this.quotas.release(authUser.id, tehranMonthKey(now));
  }

  /**
   * Claims one unit, runs `work`, and refunds the claim when `work` fails so
   * the invariant "exam created ⇔ quota consumed" holds (#133).
   */
  async runWithQuota<T>(
    authUser: AuthUser,
    work: () => Promise<T>,
    now = new Date(),
  ): Promise<T> {
    await this.consume(authUser, now);
    try {
      return await work();
    } catch (error) {
      try {
        await this.release(authUser, now);
      } catch {
        // Keep the original failure; at worst one unit stays consumed and
        // the cap still bounds usage.
      }
      throw error;
    }
  }
}
