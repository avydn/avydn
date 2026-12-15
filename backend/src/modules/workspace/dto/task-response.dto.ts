import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TaskSummaryResponseDto {
  @ApiProperty()
  overdue!: number;

  @ApiProperty()
  dueToday!: number;

  @ApiProperty()
  dueThisWeek!: number;

  @ApiProperty()
  open!: number;

  @ApiProperty()
  completedThisWeek!: number;

  @ApiProperty()
  estimatedMinutesToday!: number;
}

export class TaskResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  studentId!: string;

  @ApiPropertyOptional({ nullable: true })
  createdByUserId!: string | null;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty()
  subject!: string;

  @ApiProperty({ example: '2026-08-20' })
  dueDate!: string;

  @ApiProperty()
  estimatedMinutes!: number;

  @ApiProperty({ enum: ['urgent', 'important', 'normal'] })
  priority!: string;

  @ApiProperty({ enum: ['todo', 'in_progress', 'done'] })
  status!: string;

  @ApiProperty({ enum: ['study', 'homework', 'exam'] })
  kind!: string;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class TaskListResponseDto {
  @ApiProperty()
  studentId!: string;

  @ApiProperty({ type: [TaskResponseDto] })
  items!: TaskResponseDto[];

  @ApiProperty({ type: TaskSummaryResponseDto })
  summary!: TaskSummaryResponseDto;
}

export class CalendarDayResponseDto {
  @ApiProperty()
  date!: string;

  @ApiProperty()
  isToday!: boolean;

  @ApiProperty()
  isWeekend!: boolean;

  @ApiProperty({ type: [TaskResponseDto] })
  tasks!: TaskResponseDto[];
}

export class TaskCalendarResponseDto {
  @ApiProperty()
  studentId!: string;

  @ApiProperty()
  from!: string;

  @ApiProperty()
  to!: string;

  @ApiProperty()
  today!: string;

  @ApiProperty({ type: [CalendarDayResponseDto] })
  days!: CalendarDayResponseDto[];

  @ApiProperty({ type: TaskSummaryResponseDto })
  summary!: TaskSummaryResponseDto;
}
