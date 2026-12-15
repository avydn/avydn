import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class OpenSupportThreadDto {
  @ApiPropertyOptional({ example: 'پشتیبانی Novis (دمو)' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  subject?: string;
}

export class SendMessageDto {
  @ApiProperty({ example: 'یک تمرین از مشتق بده' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;
}

export class SimulateReplyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content?: string;
}

export class ListMessagesQueryDto {
  @ApiPropertyOptional({ description: 'ISO date cursor' })
  @IsOptional()
  @IsDateString()
  before?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
