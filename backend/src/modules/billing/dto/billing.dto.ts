import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  STUDENT_MONTHLY_PLAN_CODE,
  STUDENT_YEARLY_PLAN_CODE,
} from '../domain/plans';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CheckoutDto {
  @ApiProperty({
    enum: [STUDENT_MONTHLY_PLAN_CODE, STUDENT_YEARLY_PLAN_CODE],
    example: STUDENT_MONTHLY_PLAN_CODE,
  })
  @IsString()
  @IsIn([STUDENT_MONTHLY_PLAN_CODE, STUDENT_YEARLY_PLAN_CODE])
  planCode!: string;

  @ApiProperty({
    example: true,
    description: 'Must be true; payer accepts /terms and /privacy',
  })
  @IsBoolean()
  acceptedTerms!: boolean;

  @ApiPropertyOptional({
    description: 'Required when a parent pays for a linked child',
  })
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;
}

export class ZarinpalWebhookDto {
  @ApiProperty({ example: 'A000000000000000000000000000000000000' })
  @IsString()
  @MaxLength(128)
  authority!: string;

  @ApiPropertyOptional({ enum: ['OK', 'NOK'], example: 'OK' })
  @IsOptional()
  @IsString()
  @IsIn(['OK', 'NOK', 'ok', 'nok'])
  status?: string;
}

export class RequestRefundDto {
  @ApiProperty({ format: 'uuid' })
  @IsString()
  @Matches(UUID_RE, { message: 'paymentId must be a UUID' })
  paymentId!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({
    maxLength: 128,
    description: 'Client idempotency key; replay returns the same request',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotencyKey?: string;
}

export class RejectRefundDto {
  @ApiProperty({ maxLength: 500, description: 'Mandatory rejection reason' })
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class SandboxCompleteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'paymentId must be a UUID' })
  paymentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  authority?: string;
}
