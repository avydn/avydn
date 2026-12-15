import type { Type } from '@nestjs/common';
import { BillingSandboxController } from './billing-sandbox.controller';
import { BillingWebhookController } from './billing-webhook.controller';
import { BillingController } from './billing.controller';

export function billingHttpControllers(
  nodeEnv = process.env.NODE_ENV ?? 'development',
): Type<unknown>[] {
  const controllers: Type<unknown>[] = [
    BillingController,
    BillingWebhookController,
  ];
  if (nodeEnv !== 'production') {
    controllers.push(BillingSandboxController);
  }
  return controllers;
}
