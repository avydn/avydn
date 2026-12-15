import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class TakerQuestionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  points!: number;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  stem!: string;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  choices!: Array<{ key: string; text: string }>;
}

class TakerExamDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  subject!: string;

  @ApiPropertyOptional({ nullable: true })
  topic!: string | null;

  @ApiProperty()
  grade!: number;

  @ApiPropertyOptional({ nullable: true })
  durationMinutes!: number | null;

  @ApiProperty()
  questionCount!: number;

  @ApiProperty({ type: [TakerQuestionDto] })
  questions!: TakerQuestionDto[];
}

class SavedAnswerDto {
  @ApiProperty()
  examQuestionId!: string;

  @ApiPropertyOptional({ nullable: true })
  selectedKey!: string | null;

  @ApiPropertyOptional({ nullable: true })
  essayText!: string | null;
}

export class ExamAttemptResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  examId!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  startedAt!: string;

  @ApiPropertyOptional({ nullable: true })
  durationSeconds!: number | null;

  @ApiProperty({ type: TakerExamDto })
  exam!: TakerExamDto;

  @ApiProperty({ type: [TakerQuestionDto] })
  questions!: TakerQuestionDto[];

  @ApiProperty({ type: [SavedAnswerDto] })
  answers!: SavedAnswerDto[];

  @ApiPropertyOptional({ nullable: true })
  answersSavedAt!: string | null;
}

export class ExamSavedAnswersResponseDto {
  @ApiProperty()
  answersSavedAt!: string;
}

class ResultQuestionDto {
  @ApiProperty()
  examQuestionId!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  stem!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  points!: number;

  @ApiPropertyOptional({ nullable: true })
  selectedKey!: string | null;

  @ApiPropertyOptional({ nullable: true })
  correctKey!: string | null;

  @ApiPropertyOptional({ nullable: true })
  essayText!: string | null;

  @ApiPropertyOptional({ nullable: true })
  isCorrect!: boolean | null;

  @ApiPropertyOptional({ nullable: true })
  awardedPoints!: number | null;

  @ApiPropertyOptional({ nullable: true })
  grader!: string | null;

  @ApiPropertyOptional({ nullable: true })
  explanation!: string | null;
}

export class ExamResultResponseDto {
  @ApiProperty()
  attemptId!: string;

  @ApiProperty()
  examTitle!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  score!: number;

  @ApiProperty()
  maxScore!: number;

  @ApiProperty()
  percent!: number;

  @ApiProperty()
  correctCount!: number;

  @ApiProperty()
  wrongCount!: number;

  @ApiProperty()
  blankCount!: number;

  @ApiProperty()
  essayPending!: boolean;

  @ApiProperty({ type: [ResultQuestionDto] })
  questions!: ResultQuestionDto[];

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  topicBreakdown!: Array<{
    topic: string;
    correct: number;
    total: number;
    percent: number;
  }>;
}

export class ExamAttemptListResponseDto {
  @ApiProperty({ type: 'array', items: { type: 'object' } })
  items!: Array<Record<string, unknown>>;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class ExamAnalysisResponseDto {
  @ApiProperty({ type: Object })
  exam!: Record<string, unknown>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  scoreDistribution!: Array<{ bucket: string; count: number }>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  questions!: Array<Record<string, unknown>>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  topics!: Array<Record<string, unknown>>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  timeline!: Array<Record<string, unknown>>;
}

export class StudentExamAnalyticsResponseDto {
  @ApiProperty()
  studentId!: string;

  @ApiProperty()
  from!: string;

  @ApiProperty()
  to!: string;

  @ApiProperty()
  completedCount!: number;

  @ApiProperty()
  averagePercent!: number;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  trend!: Array<Record<string, unknown>>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  subjects!: Array<Record<string, unknown>>;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  topics!: Array<Record<string, unknown>>;
}
