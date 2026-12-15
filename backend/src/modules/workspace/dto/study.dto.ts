import { Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  IsIn,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  DURATION_MINUTES_MAX,
  DURATION_MINUTES_MIN,
  FOCUS_SCORE_MAX,
  FOCUS_SCORE_MIN,
  STUDY_API_SOURCES,
  STUDY_NOTE_MAX,
  STUDY_TOPIC_MAX,
} from '../domain/study-session';
import { STUDY_RANGES } from '../domain/study-stats';
import { STUDY_PAGE_SIZE_MAX } from '../application/list-study-sessions.use-case';

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateStudySessionDto {
  @ApiProperty({ example: 'math' })
  @IsString()
  @MaxLength(40)
  subject!: string;

  @ApiPropertyOptional({ maxLength: STUDY_TOPIC_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(STUDY_TOPIC_MAX)
  topic?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  taskId?: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  startedAt!: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  endedAt?: string;

  @ApiPropertyOptional({
    minimum: DURATION_MINUTES_MIN,
    maximum: DURATION_MINUTES_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(DURATION_MINUTES_MIN)
  @Max(DURATION_MINUTES_MAX)
  durationMinutes?: number;

  @ApiPropertyOptional({ minimum: FOCUS_SCORE_MIN, maximum: FOCUS_SCORE_MAX })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FOCUS_SCORE_MIN)
  @Max(FOCUS_SCORE_MAX)
  focusScore?: number;

  @ApiPropertyOptional({ enum: STUDY_API_SOURCES })
  @IsOptional()
  @IsIn([...STUDY_API_SOURCES])
  source?: (typeof STUDY_API_SOURCES)[number];

  @ApiPropertyOptional({ maxLength: STUDY_NOTE_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(STUDY_NOTE_MAX)
  note?: string;
}

export class UpdateStudySessionDto extends PartialType(CreateStudySessionDto) {}

export class ListStudySessionsQueryDto {
  @ApiPropertyOptional({ pattern: DAY_KEY_PATTERN.source })
  @IsOptional()
  @Matches(DAY_KEY_PATTERN)
  from?: string;

  @ApiPropertyOptional({ pattern: DAY_KEY_PATTERN.source })
  @IsOptional()
  @Matches(DAY_KEY_PATTERN)
  to?: string;

  @ApiPropertyOptional({ example: 'math' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  subject?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: STUDY_PAGE_SIZE_MAX,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(STUDY_PAGE_SIZE_MAX)
  pageSize?: number;
}

export class StudyStatsQueryDto {
  @ApiPropertyOptional({ enum: STUDY_RANGES, default: 'week' })
  @IsOptional()
  @IsIn([...STUDY_RANGES])
  range?: (typeof STUDY_RANGES)[number];
}
