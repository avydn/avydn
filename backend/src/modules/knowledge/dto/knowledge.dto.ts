import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const KNOWLEDGE_SOURCE_TYPES = [
  'textbook',
  'question_bank',
  'note',
  'past_exam',
] as const;

export const KNOWLEDGE_STATUSES = [
  'pending',
  'processing',
  'ready',
  'failed',
] as const;

export class CreateKnowledgeTextDto {
  @ApiProperty({ example: 'مبانی مشتق' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiProperty({ example: 'math' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subject!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  track?: string;

  @ApiProperty({ description: 'Plain text up to 500k characters' })
  @IsString()
  @MinLength(1)
  @MaxLength(500_000)
  content!: string;

  @ApiPropertyOptional({ enum: KNOWLEDGE_SOURCE_TYPES })
  @IsOptional()
  @IsIn([...KNOWLEDGE_SOURCE_TYPES])
  sourceType?: (typeof KNOWLEDGE_SOURCE_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceId?: string;
}

export class ListKnowledgeQueryDto {
  @ApiPropertyOptional({ example: 'math' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional({ enum: KNOWLEDGE_STATUSES })
  @IsOptional()
  @IsIn([...KNOWLEDGE_STATUSES])
  status?: (typeof KNOWLEDGE_STATUSES)[number];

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
}

export class SearchKnowledgeDto {
  @ApiProperty({ example: 'مشتق چیست؟' })
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  query!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  topK?: number;
}
