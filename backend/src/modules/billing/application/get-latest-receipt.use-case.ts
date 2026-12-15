import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import type { PaymentReceipt } from '../domain/payment-receipt';
import { toPaymentReceipt } from '../domain/payment-receipt';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
} from '../infrastructure/persistence/billing.repository';
import { resolveBillingBeneficiary } from './resolve-beneficiary';

@Injectable()
export class GetLatestReceiptUseCase {
  constructor(
    private readonly profiles: ProfileFacade,
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId?: string,
  ): Promise<PaymentReceipt | null> {
    if (authUser.role === 'parent' && !studentId) {
      const payment = await this.billing.findLatestPaidByPayer(authUser.id);
      return payment ? toPaymentReceipt(payment) : null;
    }

    const beneficiaryId = await resolveBillingBeneficiary(
      this.profiles,
      authUser,
      studentId,
    );
    const payment =
      await this.billing.findLatestPaidForBeneficiary(beneficiaryId);
    return payment ? toPaymentReceipt(payment) : null;
  }
}
