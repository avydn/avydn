import { Inject, Injectable } from '@nestjs/common';
import {
  FREE_DAILY_QUESTION_LIMIT,
  FREE_PLAN_CODE,
  getPlan,
} from '../domain/plans';
import type { BillingEntitlement } from '../domain/billing.types';
import { isExpiringSoon } from '../domain/expiry-reminder';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
} from '../infrastructure/persistence/billing.repository';

@Injectable()
export class GetEntitlementUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(userId: string, now = new Date()): Promise<BillingEntitlement> {
    const live = await this.billing.findLiveSubscription(userId, now);
    if (live) {
      const plan = getPlan(live.planCode);
      return {
        beneficiaryUserId: userId,
        planCode: live.planCode,
        status: 'active',
        startsAt: live.startsAt,
        endsAt: live.endsAt,
        dailyQuestionLimit:
          plan?.dailyQuestionLimit ?? FREE_DAILY_QUESTION_LIMIT,
        provider: live.provider,
        expiringSoon: isExpiringSoon('active', live.endsAt, now),
      };
    }

    const latest = await this.billing.findLatestSubscription(userId);
    if (latest) {
      return {
        beneficiaryUserId: userId,
        planCode: latest.planCode,
        status: 'expired',
        startsAt: latest.startsAt,
        endsAt: latest.endsAt,
        dailyQuestionLimit: FREE_DAILY_QUESTION_LIMIT,
        provider: latest.provider,
        expiringSoon: false,
      };
    }

    return {
      beneficiaryUserId: userId,
      planCode: FREE_PLAN_CODE,
      status: 'free',
      startsAt: null,
      endsAt: null,
      dailyQuestionLimit: FREE_DAILY_QUESTION_LIMIT,
      provider: null,
      expiringSoon: false,
    };
  }
}
