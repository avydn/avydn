import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PLAN_DAILY_MINUTES_MAX,
  PLAN_DAILY_MINUTES_MIN,
} from '../../workspace/domain/study-plan';

export class PlanPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  examSoon?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeReview?: boolean;
}

export class GenerateStudyPlanDto {
  @ApiPropertyOptional({ example: '2026-12-12' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @ApiPropertyOptional({
    minimum: PLAN_DAILY_MINUTES_MIN,
    maximum: PLAN_DAILY_MINUTES_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PLAN_DAILY_MINUTES_MIN)
  @Max(PLAN_DAILY_MINUTES_MAX)
  dailyMinutes?: number;

  @ApiPropertyOptional({ type: [Number], example: [5] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOff?: number[];

  @ApiPropertyOptional({ type: [String], example: ['math'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  focusSubjects?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanPreferencesDto)
  preferences?: PlanPreferencesDto;
}

export class PlanItemInputDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: '2026-12-12' })
  @IsString()
  @MinLength(10)
  @MaxLength(10)
  day!: string;

  @ApiProperty({ example: 'math' })
  @IsString()
  subject!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;

  @ApiProperty({ example: 'مرور معادله درجه دو' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title!: string;

  @ApiProperty({ minimum: 5, maximum: 480 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes!: number;

  @ApiPropertyOptional({ enum: ['study', 'homework', 'exam'] })
  @IsOptional()
  @IsIn(['study', 'homework', 'exam'])
  kind?: 'study' | 'homework' | 'exam';

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateStudyPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  rationale?: string | null;

  @ApiPropertyOptional({ type: [PlanItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => PlanItemInputDto)
  items?: PlanItemInputDto[];
}

export class ListStudyPlansQueryDto {
  @ApiPropertyOptional({ enum: ['draft', 'active', 'archived'] })
  @IsOptional()
  @IsIn(['draft', 'active', 'archived'])
  status?: 'draft' | 'active' | 'archived';
}
