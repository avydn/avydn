import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { BillingFacade } from './application/billing.facade';
import { BillingExceptionFilter } from './billing.exception-filter';
import type { BillingEntitlement } from './domain/billing.types';
import type { PaymentReceipt } from './domain/payment-receipt';
import type { PlanDefinition } from './domain/plans';
import {
  CheckoutResponseDto,
  BillingQuotaResponseDto,
  BillingReceiptResponseDto,
  PlanResponseDto,
  SubscriptionResponseDto,
} from './dto/billing-response.dto';
import { CheckoutDto } from './dto/billing.dto';

@ApiTags('billing')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(BillingExceptionFilter)
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingFacade) {}

  @Get('plans')
  @ApiOperation({ summary: 'List purchasable B2C student plans' })
  @ApiOkResponse({ type: [PlanResponseDto] })
  listPlans() {
    return this.billing.listPlans().map(serializePlan);
  }

  @Post('checkout')
  @ApiOperation({ summary: 'Start checkout for a student subscription plan' })
  @ApiCreatedResponse({ type: CheckoutResponseDto })
  checkout(@CurrentUser() user: AuthUser, @Body() body: CheckoutDto) {
    return this.billing.checkout(user, body);
  }

  @Get('subscription')
  @ApiOperation({ summary: 'Get the current subscription for the beneficiary' })
  @ApiQuery({ name: 'studentId', required: false })
  @ApiOkResponse({ type: SubscriptionResponseDto })
  async getSubscription(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ) {
    const entitlement = await this.billing.getSubscription(user, studentId);
    return serializeSubscription(entitlement);
  }

  @Get('quota')
  @ApiOperation({
    summary: 'Get the daily AI question limit from the current plan',
  })
  @ApiQuery({ name: 'studentId', required: false })
  @ApiOkResponse({ type: BillingQuotaResponseDto })
  async getQuota(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ) {
    const quota = await this.billing.getQuota(user, studentId);
    return {
      date: quota.date,
      planCode: quota.planCode,
      dailyQuestionLimit: quota.dailyQuestionLimit,
      status: quota.status,
      endsAt: quota.endsAt?.toISOString() ?? null,
      expiringSoon: quota.expiringSoon,
    };
  }

  @Get('receipt')
  @ApiOperation({
    summary: 'Get the latest successful payment receipt for the beneficiary',
  })
  @ApiQuery({ name: 'studentId', required: false })
  @ApiOkResponse({ type: BillingReceiptResponseDto })
  async getReceipt(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ) {
    const receipt = await this.billing.getReceipt(user, studentId);
    return { receipt: receipt ? serializeReceipt(receipt) : null };
  }
}

function serializePlan(plan: PlanDefinition) {
  return {
    code: plan.code,
    nameFa: plan.nameFa,
    interval: plan.interval,
    amountToman: plan.amountToman,
    periodDays: plan.periodDays,
    dailyQuestionLimit: plan.dailyQuestionLimit,
  };
}

export function serializeSubscription(entitlement: BillingEntitlement) {
  return {
    beneficiaryUserId: entitlement.beneficiaryUserId,
    planCode: entitlement.planCode,
    status: entitlement.status,
    startsAt: entitlement.startsAt?.toISOString() ?? null,
    endsAt: entitlement.endsAt?.toISOString() ?? null,
    dailyQuestionLimit: entitlement.dailyQuestionLimit,
    provider: entitlement.provider,
    expiringSoon: entitlement.expiringSoon,
  };
}

export function serializeComplete(result: {
  alreadyProcessed: boolean;
  status: 'paid' | 'failed';
  outcome: string;
  paymentId: string;
  planCode: string;
  subscription: BillingEntitlement | null;
  receipt: PaymentReceipt | null;
}) {
  return {
    ok: result.status === 'paid',
    alreadyProcessed: result.alreadyProcessed,
    status: result.status,
    outcome: result.outcome,
    paymentId: result.paymentId,
    planCode: result.planCode,
    subscription: result.subscription
      ? serializeSubscription(result.subscription)
      : null,
    receipt: result.receipt ? serializeReceipt(result.receipt) : null,
  };
}

export function serializeReceipt(receipt: PaymentReceipt) {
  return {
    paymentId: receipt.paymentId,
    planCode: receipt.planCode,
    planNameFa: receipt.planNameFa,
    amountToman: receipt.amountToman,
    paidAt: receipt.paidAt.toISOString(),
    authority: receipt.authority,
    refId: receipt.refId,
    provider: receipt.provider,
  };
}
