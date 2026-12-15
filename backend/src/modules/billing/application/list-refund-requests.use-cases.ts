import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
  type RefundRequestRecord,
} from '../infrastructure/persistence/billing.repository';
import { assertRefundReviewer } from './review-refund.use-cases';

/** Payer sees only their own refund requests (status visibility, #6). */
@Injectable()
export class ListMyRefundRequestsUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<RefundRequestRecord[]> {
    return this.billing.listRefundRequestsForPayer(authUser.id);
  }
}

/** Support/admin (platform_admin) queue for review. */
@Injectable()
export class ListRefundRequestsForAdminUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<RefundRequestRecord[]> {
    assertRefundReviewer(authUser);
    return this.billing.listRefundRequests();
  }
}
