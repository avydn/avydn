import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import type { CheckoutCommand, CheckoutResult } from '../domain/billing.types';
import { requirePurchasablePlan, tomanToRial } from '../domain/plans';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
} from '../infrastructure/persistence/billing.repository';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../infrastructure/payment/payment.gateway';
import { resolveBillingBeneficiary } from './resolve-beneficiary';
import { BillingDomainError } from '../domain/billing.errors';

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

@Injectable()
export class StartCheckoutUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly gateway: PaymentGateway,
    private readonly profiles: ProfileFacade,
    private readonly config: ConfigService,
  ) {}

  async execute(
    authUser: AuthUser,
    command: CheckoutCommand,
  ): Promise<CheckoutResult> {
    const plan = requirePurchasablePlan(command.planCode);
    if (command.acceptedTerms !== true) {
      throw new BillingDomainError(
        'TERMS_NOT_ACCEPTED',
        'Accept the terms and privacy policy before checkout',
      );
    }
    const payer = await this.profiles.getProfile(authUser);
    if (!payer.emailVerifiedAt) {
      throw new BillingDomainError(
        'EMAIL_NOT_VERIFIED',
        'Verify your email before checkout',
      );
    }
    const beneficiaryUserId = await resolveBillingBeneficiary(
      this.profiles,
      authUser,
      command.studentId,
    );

    const paymentId = randomUUID();
    const apiPublicUrl = this.config.getOrThrow<string>(
      'app.billing.apiPublicUrl',
    );
    const apiPrefix = this.config.getOrThrow<string>('app.apiPrefix');
    const callbackUrl = joinUrl(
      apiPublicUrl,
      `${apiPrefix}/billing/callback/zarinpal`,
    );

    const created = await this.gateway.createPayment({
      amountRial: tomanToRial(plan.amountToman),
      description: `اشتراک Novis — ${plan.nameFa}`,
      callbackUrl,
      paymentId,
      email: authUser.email,
    });

    await this.billing.createPayment({
      id: paymentId,
      payerUserId: authUser.id,
      beneficiaryUserId,
      planCode: plan.code,
      amountToman: plan.amountToman,
      provider: this.gateway.providerName,
      authority: created.authority,
    });

    return {
      paymentId,
      authority: created.authority,
      paymentUrl: created.paymentUrl,
      amountToman: plan.amountToman,
      planCode: plan.code,
      provider: this.gateway.providerName,
    };
  }
}
