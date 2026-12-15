import { BillingSandboxController } from './billing-sandbox.controller';
import { billingHttpControllers } from './billing-http.controllers';
import { BillingWebhookController } from './billing-webhook.controller';
import { BillingController } from './billing.controller';

describe('billingHttpControllers', () => {
  it('registers sandbox complete outside production', () => {
    expect(billingHttpControllers('test')).toEqual([
      BillingController,
      BillingWebhookController,
      BillingSandboxController,
    ]);
    expect(billingHttpControllers('development')).toContain(
      BillingSandboxController,
    );
  });

  it('does not register sandbox complete in production', () => {
    expect(billingHttpControllers('production')).toEqual([
      BillingController,
      BillingWebhookController,
    ]);
  });
});
