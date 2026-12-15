import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { BillingDomainError } from '../domain/billing.errors';
import type { CompletePaymentResult } from '../domain/billing.types';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
} from '../infrastructure/persistence/billing.repository';
import { CompletePaymentUseCase } from './complete-payment.use-case';

@Injectable()
export class CompleteSandboxPaymentUseCase {
  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
    private readonly completePayment: CompletePaymentUseCase,
    private readonly config: ConfigService,
  ) {}

  async execute(
    authUser: AuthUser,
    input: { paymentId?: string; authority?: string },
  ): Promise<CompletePaymentResult> {
    const nodeEnv = this.config.get<string>('app.nodeEnv') ?? 'development';
    if (nodeEnv !== 'development' && nodeEnv !== 'test') {
      throw new BillingDomainError(
        'SANDBOX_DISABLED',
        'تکمیل آزمایشی فقط در محیط توسعه در دسترس است.',
      );
    }

    const payment = input.paymentId
      ? await this.billing.findPaymentById(input.paymentId)
      : input.authority
        ? await this.billing.findPaymentByAuthority(input.authority)
        : null;

    if (!payment) {
      throw new BillingDomainError('NOT_FOUND', 'پرداخت پیدا نشد.');
    }
    if (payment.payerUserId !== authUser.id) {
      throw new BillingDomainError(
        'FORBIDDEN',
        'این پرداخت متعلق به شما نیست.',
      );
    }
    if (payment.provider !== 'fake') {
      throw new BillingDomainError(
        'VALIDATION',
        'تکمیل آزمایشی فقط برای درگاه نمایشی است.',
      );
    }

    return this.completePayment.execute({
      authority: payment.authority,
      status: 'OK',
    });
  }
}
