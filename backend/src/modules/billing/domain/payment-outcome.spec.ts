import { isGatewayOkStatus, isPaymentOutcome } from './payment-outcome';

describe('payment outcomes', () => {
  it('treats missing or OK gateway status as success', () => {
    expect(isGatewayOkStatus(undefined)).toBe(true);
    expect(isGatewayOkStatus('OK')).toBe(true);
    expect(isGatewayOkStatus('ok')).toBe(true);
    expect(isGatewayOkStatus('NOK')).toBe(false);
    expect(isGatewayOkStatus('nok')).toBe(false);
  });

  it('accepts known result-page outcomes', () => {
    expect(isPaymentOutcome('cancelled')).toBe(true);
    expect(isPaymentOutcome('missing_authority')).toBe(true);
    expect(isPaymentOutcome('failed')).toBe(false);
    expect(isPaymentOutcome(null)).toBe(false);
  });
});
