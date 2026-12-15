import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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
  RefundRequestResponseDto,
  SubscriptionResponseDto,
} from './dto/billing-response.dto';
import {
  CheckoutDto,
  RejectRefundDto,
  RequestRefundDto,
} from './dto/billing.dto';
import type { RefundRequestRecord } from './infrastructure/persistence/billing.repository';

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

  @Post('refunds')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Request a refund for an eligible paid payment (within 7 days, no use after payment)',
  })
  @ApiCreatedResponse({ type: RefundRequestResponseDto })
  async requestRefund(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestRefundDto,
  ) {
    const refund = await this.billing.requestRefund(user, body);
    return serializeRefund(refund);
  }

  @Get('refunds')
  @ApiOperation({ summary: 'List the payer’s own refund requests' })
  @ApiOkResponse({ type: [RefundRequestResponseDto] })
  async listMyRefunds(@CurrentUser() user: AuthUser) {
    const refunds = await this.billing.listMyRefundRequests(user);
    return refunds.map(serializeRefund);
  }

  @Get('admin/refunds')
  @ApiOperation({
    summary: 'List all refund requests for support review (platform_admin)',
  })
  @ApiOkResponse({ type: [RefundRequestResponseDto] })
  async listAdminRefunds(@CurrentUser() user: AuthUser) {
    const refunds = await this.billing.listAdminRefundRequests(user);
    return refunds.map(serializeRefund);
  }

  @Post('admin/refunds/:refundId/approve')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Approve a refund and execute the gateway refund exactly once (platform_admin)',
  })
  @ApiOkResponse({ type: RefundRequestResponseDto })
  async approveRefund(
    @CurrentUser() user: AuthUser,
    @Param('refundId', ParseUUIDPipe) refundId: string,
  ) {
    const refund = await this.billing.approveRefund(user, refundId);
    return serializeRefund(refund);
  }

  @Post('admin/refunds/:refundId/reject')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Reject a refund request with a mandatory reason (platform_admin)',
  })
  @ApiOkResponse({ type: RefundRequestResponseDto })
  async rejectRefund(
    @CurrentUser() user: AuthUser,
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: RejectRefundDto,
  ) {
    const refund = await this.billing.rejectRefund(user, refundId, body.reason);
    return serializeRefund(refund);
  }
}

export function serializeRefund(refund: RefundRequestRecord) {
  return {
    id: refund.id,
    paymentId: refund.paymentId,
    subscriptionId: refund.subscriptionId,
    amountToman: refund.amountToman,
    reason: refund.reason,
    status: refund.status,
    reviewReason: refund.reviewReason,
    reviewedAt: refund.reviewedAt?.toISOString() ?? null,
    gatewayRefundRef: refund.gatewayRefundRef,
    createdAt: refund.createdAt.toISOString(),
    updatedAt: refund.updatedAt.toISOString(),
  };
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
