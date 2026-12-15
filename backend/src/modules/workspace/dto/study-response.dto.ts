import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { STUDY_RANGES } from '../domain/study-stats';

export class StudySessionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  studentId!: string;

  @ApiProperty({ example: 'math' })
  subject!: string;

  @ApiPropertyOptional({ nullable: true })
  topic!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  taskId!: string | null;

  @ApiProperty({ format: 'date-time' })
  startedAt!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  endedAt!: string | null;

  @ApiProperty({ minimum: 1 })
  durationMinutes!: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5, nullable: true })
  focusScore!: number | null;

  @ApiProperty({ example: 'manual' })
  source!: string;

  @ApiPropertyOptional({ nullable: true })
  note!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class StudySessionMutationResponseDto {
  @ApiProperty({ type: StudySessionResponseDto })
  session!: StudySessionResponseDto;

  @ApiProperty({ description: 'Overlapping sessions are allowed' })
  overlapWarning!: boolean;
}

export class StudySessionListResponseDto {
  @ApiProperty({ type: [StudySessionResponseDto] })
  items!: StudySessionResponseDto[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1 })
  pageSize!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ minimum: 0 })
  totalMinutes!: number;

  @ApiProperty({ example: '2026-12-02' })
  from!: string;

  @ApiProperty({ example: '2026-12-08' })
  to!: string;
}

export class StudyDailyPointDto {
  @ApiProperty({ example: '2026-12-08' })
  date!: string;

  @ApiProperty({ minimum: 0 })
  minutes!: number;
}

export class StudySubjectShareDto {
  @ApiProperty({ example: 'math' })
  subject!: string;

  @ApiProperty({ minimum: 0 })
  minutes!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  share!: number;
}

export class StudyWeekdayPointDto {
  @ApiProperty({ minimum: 0, maximum: 6 })
  weekday!: number;

  @ApiProperty({ minimum: 0 })
  minutes!: number;
}

export class StudyStatsResponseDto {
  @ApiProperty({ enum: STUDY_RANGES })
  range!: string;

  @ApiProperty({ example: '2026-12-02' })
  from!: string;

  @ApiProperty({ example: '2026-12-08' })
  to!: string;

  @ApiProperty({ minimum: 0 })
  totalMinutes!: number;

  @ApiProperty({ minimum: 0 })
  todayMinutes!: number;

  @ApiPropertyOptional({ nullable: true })
  targetMinutes!: number | null;

  @ApiProperty({ minimum: 0 })
  streakDays!: number;

  @ApiProperty({ type: [StudyDailyPointDto] })
  daily!: StudyDailyPointDto[];

  @ApiProperty({ type: [StudySubjectShareDto] })
  bySubject!: StudySubjectShareDto[];

  @ApiProperty({ type: [StudyWeekdayPointDto] })
  byWeekday!: StudyWeekdayPointDto[];
}

export class StudyTargetResponseDto {
  @ApiProperty({ minimum: 60, maximum: 10_080, nullable: true })
  weeklyStudyTargetMinutes!: number | null;
}
