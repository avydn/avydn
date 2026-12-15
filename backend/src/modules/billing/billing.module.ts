import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../../common/auth';
import { MailModule } from '../mail/mail.module';
import { ProfileModule } from '../profile/profile.module';
import { BillingFacade } from './application/billing.facade';
import { CompletePaymentUseCase } from './application/complete-payment.use-case';
import { CompleteSandboxPaymentUseCase } from './application/complete-sandbox-payment.use-case';
import { GetEntitlementUseCase } from './application/get-entitlement.use-case';
import { GetLatestReceiptUseCase } from './application/get-latest-receipt.use-case';
import { GetQuotaEntitlementUseCase } from './application/get-quota-entitlement.use-case';
import { GetSubscriptionUseCase } from './application/get-subscription.use-case';
import { ListPlansUseCase } from './application/list-plans.use-case';
import {
  ListMyRefundRequestsUseCase,
  ListRefundRequestsForAdminUseCase,
} from './application/list-refund-requests.use-cases';
import { RequestRefundUseCase } from './application/request-refund.use-case';
import {
  ApproveRefundUseCase,
  RejectRefundUseCase,
} from './application/review-refund.use-cases';
import { SendExpiryRemindersUseCase } from './application/send-expiry-reminders.use-case';
import { StartCheckoutUseCase } from './application/start-checkout.use-case';
import { billingHttpControllers } from './billing-http.controllers';
import { ExpiryReminderWorker } from './expiry-reminder.worker';
import { BILLING_REPOSITORY } from './infrastructure/persistence/billing.repository';
import { PrismaBillingRepository } from './infrastructure/persistence/prisma-billing.repository';
import { PAYMENT_GATEWAY } from './infrastructure/payment/payment.gateway';
import { createPaymentGateway } from './infrastructure/payment/payment-gateway.factory';

@Module({
  imports: [ProfileModule, MailModule],
  controllers: billingHttpControllers(),
  providers: [
    AuthGuard,
    {
      provide: BILLING_REPOSITORY,
      useClass: PrismaBillingRepository,
    },
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
        const provider = config.get<string>('app.billing.provider') ?? 'fake';
        const merchantId = (
          config.get<string>('app.billing.zarinpal.merchantId') ?? ''
        ).trim();
        const accessToken = (
          config.get<string>('app.billing.zarinpal.accessToken') ?? ''
        ).trim();
        const sandbox =
          config.get<boolean>('app.billing.zarinpal.sandbox') ??
          nodeEnv !== 'production';
        const apiPublicUrl =
          config.get<string>('app.billing.apiPublicUrl') ??
          'http://localhost:3001';
        const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api/v1';

        return createPaymentGateway({
          nodeEnv,
          provider,
          merchantId,
          sandbox,
          apiPublicUrl,
          apiPrefix,
          accessToken,
        });
      },
    },
    ListPlansUseCase,
    StartCheckoutUseCase,
    GetEntitlementUseCase,
    GetSubscriptionUseCase,
    GetQuotaEntitlementUseCase,
    GetLatestReceiptUseCase,
    CompletePaymentUseCase,
    CompleteSandboxPaymentUseCase,
    SendExpiryRemindersUseCase,
    RequestRefundUseCase,
    ListMyRefundRequestsUseCase,
    ListRefundRequestsForAdminUseCase,
    ApproveRefundUseCase,
    RejectRefundUseCase,
    ExpiryReminderWorker,
    BillingFacade,
  ],
  exports: [BillingFacade],
})
export class BillingModule {}
