export const PAYMENT_OUTCOMES = [
  'paid',
  'already_processed',
  'cancelled',
  'gateway_failed',
  'missing_authority',
  'not_found',
] as const;

export type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];

export function isPaymentOutcome(
  value: string | null,
): value is PaymentOutcome {
  return (
    value !== null && (PAYMENT_OUTCOMES as readonly string[]).includes(value)
  );
}

export function isGatewayOkStatus(status: string | undefined): boolean {
  return (status ?? 'OK').trim().toUpperCase() === 'OK';
}
