import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { BillingFacade } from '../../billing/application/billing.facade';
import { tehranDayDate } from '../domain/quota-day';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
  type DailyUsageRecord,
} from '../infrastructure/persistence/conversation.repository';
import { assertStudent } from './student-access';

@Injectable()
export class GetDailyUsageUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    private readonly billing: BillingFacade,
  ) {}

  async execute(authUser: AuthUser): Promise<DailyUsageRecord> {
    assertStudent(authUser);
    const usage = await this.conversations.getUsage(
      authUser.id,
      tehranDayDate(),
    );
    const entitlement = await this.billing.getEntitlement(authUser.id);
    return {
      date: usage.date,
      used: usage.used,
      limit: entitlement.dailyQuestionLimit,
      planCode: entitlement.status === 'active' ? entitlement.planCode : 'free',
      status: entitlement.status,
      endsAt: entitlement.endsAt?.toISOString() ?? null,
      expiringSoon: entitlement.expiringSoon,
    };
  }
}
