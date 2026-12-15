import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import type { BillingEntitlement } from '../domain/billing.types';
import { GetEntitlementUseCase } from './get-entitlement.use-case';
import { resolveBillingBeneficiary } from './resolve-beneficiary';

@Injectable()
export class GetSubscriptionUseCase {
  constructor(
    private readonly profiles: ProfileFacade,
    private readonly entitlements: GetEntitlementUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId?: string,
  ): Promise<BillingEntitlement> {
    const beneficiaryId = await resolveBillingBeneficiary(
      this.profiles,
      authUser,
      studentId,
    );
    return this.entitlements.execute(beneficiaryId);
  }
}
