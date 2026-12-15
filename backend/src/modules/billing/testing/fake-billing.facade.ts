import type { BillingEntitlement } from '../domain/billing.types';

/** Test double for BillingFacade. AI Tutor only needs getDailyQuestionLimit. */
export class FakeBillingFacade {
  dailyLimit = 10;
  entitlement: BillingEntitlement = {
    beneficiaryUserId: '11111111-1111-1111-1111-111111111111',
    planCode: 'free',
    status: 'free',
    startsAt: null,
    endsAt: null,
    dailyQuestionLimit: 10,
    provider: null,
    expiringSoon: false,
  };

  getDailyQuestionLimit(): Promise<number> {
    return Promise.resolve(this.dailyLimit);
  }

  getEntitlement(userId: string): Promise<BillingEntitlement> {
    return Promise.resolve({
      ...this.entitlement,
      beneficiaryUserId: userId,
      dailyQuestionLimit: this.dailyLimit,
    });
  }
}
