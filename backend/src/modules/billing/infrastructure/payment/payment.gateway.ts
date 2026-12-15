export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export type CreateGatewayPaymentInput = {
  amountRial: number;
  description: string;
  callbackUrl: string;
  paymentId: string;
  email?: string | null;
};

export type CreateGatewayPaymentResult = {
  authority: string;
  paymentUrl: string;
};

export type VerifyGatewayPaymentInput = {
  authority: string;
  amountRial: number;
};

export type VerifyGatewayPaymentResult = {
  refId: string;
  raw: unknown;
};

export interface PaymentGateway {
  readonly providerName: string;
  createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentResult>;
  verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<VerifyGatewayPaymentResult>;
}
