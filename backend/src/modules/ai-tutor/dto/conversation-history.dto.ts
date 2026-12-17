import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsBooleanString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListConversationsQueryDto {
  @ApiPropertyOptional({ description: 'Search title and latest preview' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @ApiPropertyOptional({ description: 'true/false/1/0', default: false })
  @IsOptional()
  @IsBooleanString()
  archived?: string;
}

export class UpdateConversationDto {
  @ApiPropertyOptional({ example: 'گفتگو درباره مشتق' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title?: string;

  // #118: the PATCH body is JSON, so `archived` is a real boolean. The
  // global ValidationPipe enables implicit conversion, which would coerce
  // the strings "true"/"false" for a boolean-typed property (and turn
  // "false" into true); restoring the raw value keeps @IsBoolean() strict
  // so boolean-strings are rejected. The list query keeps
  // IsBooleanString because query params are always strings.
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ obj }) => (obj as { archived?: unknown }).archived)
  @IsBoolean()
  archived?: boolean;
}

export class ConversationMessagesQueryDto {
  @ApiPropertyOptional({ description: 'ISO date cursor' })
  @IsOptional()
  @IsString()
  before?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
