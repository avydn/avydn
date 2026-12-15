import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  ESTIMATED_MINUTES_MAX,
  ESTIMATED_MINUTES_MIN,
  TASK_KINDS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TITLE_MAX,
} from '../domain/task';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateTaskDto {
  @ApiProperty({ example: 'مرور معادله درجه دو' })
  @IsString()
  @MinLength(2)
  @MaxLength(TITLE_MAX)
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiProperty({ example: 'math' })
  @IsString()
  @MaxLength(64)
  subject!: string;

  @ApiProperty({ example: '2026-08-20', description: 'Due date YYYY-MM-DD' })
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate!: string;

  @ApiProperty({
    example: 45,
    minimum: ESTIMATED_MINUTES_MIN,
    maximum: ESTIMATED_MINUTES_MAX,
  })
  @Type(() => Number)
  @IsInt()
  @Min(ESTIMATED_MINUTES_MIN)
  @Max(ESTIMATED_MINUTES_MAX)
  estimatedMinutes!: number;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES, example: 'important' })
  @IsOptional()
  @IsIn([...TASK_PRIORITIES])
  priority?: (typeof TASK_PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_KINDS, example: 'homework' })
  @IsOptional()
  @IsIn([...TASK_KINDS])
  kind?: (typeof TASK_KINDS)[number];

  @ApiPropertyOptional({
    description: 'Required when a parent creates a task for a linked child',
  })
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;
}

export class UpdateTaskDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(TITLE_MAX)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  subject?: string;

  @ApiPropertyOptional({ example: '2026-08-21' })
  @IsOptional()
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(ESTIMATED_MINUTES_MIN)
  @Max(ESTIMATED_MINUTES_MAX)
  estimatedMinutes?: number;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn([...TASK_PRIORITIES])
  priority?: (typeof TASK_PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn([...TASK_STATUSES])
  status?: (typeof TASK_STATUSES)[number];

  @ApiPropertyOptional({ enum: TASK_KINDS })
  @IsOptional()
  @IsIn([...TASK_KINDS])
  kind?: (typeof TASK_KINDS)[number];
}

export class ListTasksQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn([...TASK_STATUSES])
  status?: (typeof TASK_STATUSES)[number];

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn([...TASK_PRIORITIES])
  priority?: (typeof TASK_PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_KINDS })
  @IsOptional()
  @IsIn([...TASK_KINDS])
  kind?: (typeof TASK_KINDS)[number];

  @ApiPropertyOptional({ example: '2026-08-01' })
  @IsOptional()
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-08-31' })
  @IsOptional()
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}

export class TaskCalendarQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;

  @ApiPropertyOptional({ example: '2026-08-01' })
  @IsOptional()
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-08-31' })
  @IsOptional()
  @IsString()
  @Matches(DAY_KEY_RE, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}
