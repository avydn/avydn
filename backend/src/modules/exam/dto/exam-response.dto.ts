import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class QuestionChoiceDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  text!: string;
}

export class QuestionBankItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  difficulty!: string;

  @ApiProperty()
  grade!: number;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  topic!: string;

  @ApiProperty()
  stem!: string;

  @ApiPropertyOptional({ type: [QuestionChoiceDto], nullable: true })
  choices!: QuestionChoiceDto[] | null;

  @ApiPropertyOptional({ nullable: true })
  correctKey!: string | null;

  @ApiPropertyOptional({ nullable: true })
  essayRubric!: string | null;

  @ApiProperty()
  source!: string;

  @ApiPropertyOptional({ nullable: true })
  year!: number | null;

  @ApiPropertyOptional({ nullable: true })
  ownerUserId!: string | null;

  @ApiProperty()
  visibility!: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  canEdit!: boolean;
}

export class QuestionBankListResponseDto {
  @ApiProperty({ type: [QuestionBankItemDto] })
  items!: QuestionBankItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

export class TopicsResponseDto {
  @ApiProperty({ type: [String] })
  topics!: string[];
}

export class ExamQuestionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  questionId!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  points!: number;

  @ApiProperty({ type: QuestionBankItemDto })
  question!: QuestionBankItemDto;
}

export class ExamResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  creatorUserId!: string;

  @ApiPropertyOptional({ nullable: true })
  ownerStudentId!: string | null;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  grade!: number;

  @ApiProperty()
  subject!: string;

  @ApiPropertyOptional({ nullable: true })
  topic!: string | null;

  @ApiPropertyOptional({ nullable: true })
  difficulty!: string | null;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  questionCount!: number;

  @ApiProperty()
  includeAnswerKey!: boolean;

  @ApiProperty({ enum: ['owner', 'cohort', 'public'] })
  access!: string;

  @ApiPropertyOptional({ nullable: true })
  durationMinutes!: number | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;

  @ApiPropertyOptional({ type: [ExamQuestionDto] })
  questions?: ExamQuestionDto[];
}

export class ExamListResponseDto {
  @ApiProperty({ type: [ExamResponseDto] })
  items!: ExamResponseDto[];
}

export class ExamQuotaResponseDto {
  @ApiProperty({ example: '2026-08' })
  month!: string;

  @ApiProperty()
  used!: number;

  @ApiPropertyOptional({ nullable: true })
  limit!: number | null;

  @ApiProperty()
  unlimited!: boolean;
}
