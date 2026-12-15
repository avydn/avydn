import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PlanResponseDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  nameFa!: string;

  @ApiProperty({ enum: ['monthly', 'yearly'] })
  interval!: string;

  @ApiProperty()
  amountToman!: number;

  @ApiProperty()
  periodDays!: number;

  @ApiProperty()
  dailyQuestionLimit!: number;
}

export class CheckoutResponseDto {
  @ApiProperty()
  paymentId!: string;

  @ApiProperty()
  authority!: string;

  @ApiProperty()
  paymentUrl!: string;

  @ApiProperty()
  amountToman!: number;

  @ApiProperty()
  planCode!: string;

  @ApiProperty({ example: 'fake' })
  provider!: string;
}

export class SubscriptionResponseDto {
  @ApiProperty()
  beneficiaryUserId!: string;

  @ApiProperty()
  planCode!: string;

  @ApiProperty({ enum: ['free', 'active', 'expired'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  startsAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiProperty()
  dailyQuestionLimit!: number;

  @ApiPropertyOptional({ nullable: true })
  provider!: string | null;

  @ApiProperty()
  expiringSoon!: boolean;
}

export class BillingQuotaResponseDto {
  @ApiProperty({ example: '2026-08-17' })
  date!: string;

  @ApiProperty()
  planCode!: string;

  @ApiProperty()
  dailyQuestionLimit!: number;

  @ApiProperty({ enum: ['free', 'active', 'expired'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiProperty()
  expiringSoon!: boolean;
}

export class PaymentReceiptResponseDto {
  @ApiProperty()
  paymentId!: string;

  @ApiProperty()
  planCode!: string;

  @ApiProperty()
  planNameFa!: string;

  @ApiProperty()
  amountToman!: number;

  @ApiProperty()
  paidAt!: string;

  @ApiProperty()
  authority!: string;

  @ApiPropertyOptional({ nullable: true })
  refId!: string | null;

  @ApiProperty()
  provider!: string;
}

export class BillingReceiptResponseDto {
  @ApiPropertyOptional({ type: PaymentReceiptResponseDto, nullable: true })
  receipt!: PaymentReceiptResponseDto | null;
}

export const REFUND_REQUEST_STATUSES = [
  'pending_review',
  'approved',
  'rejected',
  'processing',
  'refunded',
  'failed',
] as const;

export class RefundRequestResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  paymentId!: string;

  @ApiPropertyOptional({ nullable: true })
  subscriptionId!: string | null;

  @ApiProperty()
  amountToman!: number;

  @ApiPropertyOptional({ nullable: true })
  reason!: string | null;

  @ApiProperty({ enum: REFUND_REQUEST_STATUSES })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  reviewReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reviewedAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gatewayRefundRef!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class PaymentCompleteResponseDto {
  @ApiProperty()
  ok!: boolean;

  @ApiProperty()
  alreadyProcessed!: boolean;

  @ApiProperty({ enum: ['paid', 'failed'] })
  status!: string;

  @ApiProperty({
    enum: [
      'paid',
      'already_processed',
      'cancelled',
      'gateway_failed',
      'missing_authority',
      'not_found',
    ],
  })
  outcome!: string;

  @ApiProperty()
  paymentId!: string;

  @ApiProperty()
  planCode!: string;

  @ApiPropertyOptional({ type: SubscriptionResponseDto, nullable: true })
  subscription!: SubscriptionResponseDto | null;

  @ApiPropertyOptional({ type: PaymentReceiptResponseDto, nullable: true })
  receipt!: PaymentReceiptResponseDto | null;
}
