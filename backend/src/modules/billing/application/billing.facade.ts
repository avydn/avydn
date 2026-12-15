import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import type {
  BillingEntitlement,
  CheckoutCommand,
  CheckoutResult,
  CompletePaymentInput,
  CompletePaymentResult,
  PaymentReceipt,
} from '../domain/billing.types';
import type { PlanDefinition } from '../domain/plans';
import { CompletePaymentUseCase } from './complete-payment.use-case';
import { CompleteSandboxPaymentUseCase } from './complete-sandbox-payment.use-case';
import { GetEntitlementUseCase } from './get-entitlement.use-case';
import { GetLatestReceiptUseCase } from './get-latest-receipt.use-case';
import { GetQuotaEntitlementUseCase } from './get-quota-entitlement.use-case';
import { GetSubscriptionUseCase } from './get-subscription.use-case';
import { ListPlansUseCase } from './list-plans.use-case';
import {
  ListMyRefundRequestsUseCase,
  ListRefundRequestsForAdminUseCase,
} from './list-refund-requests.use-cases';
import { RequestRefundUseCase } from './request-refund.use-case';
import {
  ApproveRefundUseCase,
  RejectRefundUseCase,
} from './review-refund.use-cases';
import { SendExpiryRemindersUseCase } from './send-expiry-reminders.use-case';
import { StartCheckoutUseCase } from './start-checkout.use-case';
import type { RefundRequestRecord } from '../infrastructure/persistence/billing.repository';

/**
 * Public facade for other modules (AI Tutor, etc.).
 * Cross-module callers must use this — never Billing repositories.
 */
@Injectable()
export class BillingFacade {
  constructor(
    private readonly listPlansUseCase: ListPlansUseCase,
    private readonly startCheckoutUseCase: StartCheckoutUseCase,
    private readonly getSubscriptionUseCase: GetSubscriptionUseCase,
    private readonly getQuotaUseCase: GetQuotaEntitlementUseCase,
    private readonly getEntitlementUseCase: GetEntitlementUseCase,
    private readonly getLatestReceiptUseCase: GetLatestReceiptUseCase,
    private readonly completePaymentUseCase: CompletePaymentUseCase,
    private readonly completeSandboxUseCase: CompleteSandboxPaymentUseCase,
    private readonly sendExpiryRemindersUseCase: SendExpiryRemindersUseCase,
    private readonly requestRefundUseCase: RequestRefundUseCase,
    private readonly listMyRefundRequestsUseCase: ListMyRefundRequestsUseCase,
    private readonly listAdminRefundRequestsUseCase: ListRefundRequestsForAdminUseCase,
    private readonly approveRefundUseCase: ApproveRefundUseCase,
    private readonly rejectRefundUseCase: RejectRefundUseCase,
  ) {}

  listPlans(): PlanDefinition[] {
    return this.listPlansUseCase.execute();
  }

  checkout(
    authUser: AuthUser,
    command: CheckoutCommand,
  ): Promise<CheckoutResult> {
    return this.startCheckoutUseCase.execute(authUser, command);
  }

  getSubscription(
    authUser: AuthUser,
    studentId?: string,
  ): Promise<BillingEntitlement> {
    return this.getSubscriptionUseCase.execute(authUser, studentId);
  }

  getQuota(authUser: AuthUser, studentId?: string) {
    return this.getQuotaUseCase.execute(authUser, studentId);
  }

  getReceipt(
    authUser: AuthUser,
    studentId?: string,
  ): Promise<PaymentReceipt | null> {
    return this.getLatestReceiptUseCase.execute(authUser, studentId);
  }

  getEntitlement(userId: string): Promise<BillingEntitlement> {
    return this.getEntitlementUseCase.execute(userId);
  }

  getDailyQuestionLimit(userId: string): Promise<number> {
    return this.getEntitlementUseCase
      .execute(userId)
      .then((entitlement) => entitlement.dailyQuestionLimit);
  }

  completePayment(input: CompletePaymentInput): Promise<CompletePaymentResult> {
    return this.completePaymentUseCase.execute(input);
  }

  completeSandbox(
    authUser: AuthUser,
    input: { paymentId?: string; authority?: string },
  ): Promise<CompletePaymentResult> {
    return this.completeSandboxUseCase.execute(authUser, input);
  }

  sendExpiryReminders(now = new Date()) {
    return this.sendExpiryRemindersUseCase.execute(now);
  }

  requestRefund(
    authUser: AuthUser,
    command: { paymentId: string; reason?: string; idempotencyKey?: string },
  ): Promise<RefundRequestRecord> {
    return this.requestRefundUseCase.execute(authUser, command);
  }

  listMyRefundRequests(authUser: AuthUser): Promise<RefundRequestRecord[]> {
    return this.listMyRefundRequestsUseCase.execute(authUser);
  }

  listAdminRefundRequests(authUser: AuthUser): Promise<RefundRequestRecord[]> {
    return this.listAdminRefundRequestsUseCase.execute(authUser);
  }

  approveRefund(
    authUser: AuthUser,
    refundRequestId: string,
  ): Promise<RefundRequestRecord> {
    return this.approveRefundUseCase.execute(authUser, refundRequestId);
  }

  rejectRefund(
    authUser: AuthUser,
    refundRequestId: string,
    reviewReason: string,
  ): Promise<RefundRequestRecord> {
    return this.rejectRefundUseCase.execute(
      authUser,
      refundRequestId,
      reviewReason,
    );
  }
}
