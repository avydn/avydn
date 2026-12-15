import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { tehranDayKey } from '../domain/calendar';
import type { BillingEntitlement } from '../domain/billing.types';
import { GetEntitlementUseCase } from './get-entitlement.use-case';
import { resolveBillingBeneficiary } from './resolve-beneficiary';

export type QuotaEntitlementView = {
  date: string;
  planCode: string;
  dailyQuestionLimit: number;
  status: BillingEntitlement['status'];
  endsAt: Date | null;
  expiringSoon: boolean;
};

@Injectable()
export class GetQuotaEntitlementUseCase {
  constructor(
    private readonly profiles: ProfileFacade,
    private readonly entitlements: GetEntitlementUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId?: string,
    now = new Date(),
  ): Promise<QuotaEntitlementView> {
    const beneficiaryId = await resolveBillingBeneficiary(
      this.profiles,
      authUser,
      studentId,
    );
    const entitlement = await this.entitlements.execute(beneficiaryId, now);
    return {
      date: tehranDayKey(now),
      planCode: entitlement.planCode,
      dailyQuestionLimit: entitlement.dailyQuestionLimit,
      status: entitlement.status,
      endsAt: entitlement.endsAt,
      expiringSoon: entitlement.expiringSoon,
    };
  }
}
