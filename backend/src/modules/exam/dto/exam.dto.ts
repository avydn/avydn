import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  EXAM_ACCESSES,
  EXAM_DURATION_MAX,
  EXAM_DURATION_MIN,
  EXAM_QUESTIONS_MAX,
  EXAM_QUESTIONS_MIN,
  EXAM_STATUSES,
  TITLE_MAX,
  TOPIC_MAX,
} from '../domain/exam';
import { QUESTION_SCOPES } from '../domain/question-access';
import {
  CHOICE_TEXT_MAX,
  CHOICES_MAX,
  QUESTION_DIFFICULTIES,
  QUESTION_TYPES,
  QUESTION_VISIBILITIES,
  RUBRIC_MAX,
  SOURCE_MAX,
  STEM_MAX,
} from '../domain/question';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ListQuestionBankQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional({ example: 'math' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_MAX)
  topic?: string;

  @ApiPropertyOptional({ enum: QUESTION_DIFFICULTIES })
  @IsOptional()
  @IsIn([...QUESTION_DIFFICULTIES])
  difficulty?: (typeof QUESTION_DIFFICULTIES)[number];

  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn([...QUESTION_TYPES])
  type?: (typeof QUESTION_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @ApiPropertyOptional({ enum: QUESTION_SCOPES })
  @IsOptional()
  @IsIn([...QUESTION_SCOPES])
  scope?: (typeof QUESTION_SCOPES)[number];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includeInactive?: boolean;
}

export class ListTopicsQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional({ example: 'math' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  subject?: string;
}

export class CreateExamDto {
  @ApiProperty({ example: 'آزمون فصل ۳ ریاضی' })
  @IsString()
  @MinLength(2)
  @MaxLength(TITLE_MAX)
  title!: string;

  @ApiProperty({ example: 9 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade!: number;

  @ApiProperty({ example: 'math' })
  @IsString()
  @MaxLength(64)
  subject!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_MAX)
  topic?: string | null;

  @ApiPropertyOptional({ enum: QUESTION_DIFFICULTIES })
  @IsOptional()
  @IsIn([...QUESTION_DIFFICULTIES])
  difficulty?: (typeof QUESTION_DIFFICULTIES)[number] | null;

  @ApiProperty({ type: [String], minItems: EXAM_QUESTIONS_MIN })
  @IsArray()
  @ArrayMinSize(EXAM_QUESTIONS_MIN)
  @ArrayMaxSize(EXAM_QUESTIONS_MAX)
  @Matches(UUID_RE, { each: true, message: 'questionIds must be UUIDs' })
  questionIds!: string[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  includeAnswerKey?: boolean;

  @ApiPropertyOptional({ enum: EXAM_ACCESSES, default: 'owner' })
  @IsOptional()
  @IsIn([...EXAM_ACCESSES])
  access?: (typeof EXAM_ACCESSES)[number];

  @ApiPropertyOptional({
    nullable: true,
    minimum: EXAM_DURATION_MIN,
    maximum: EXAM_DURATION_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(EXAM_DURATION_MIN)
  @Max(EXAM_DURATION_MAX)
  durationMinutes?: number | null;

  @ApiPropertyOptional({
    description: 'Required when a parent creates an exam for a linked child',
  })
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;
}

export class GenerateExamDto {
  @ApiProperty({ example: 'آزمون ۲۰ سوالی فصل ۳' })
  @IsString()
  @MinLength(2)
  @MaxLength(TITLE_MAX)
  title!: string;

  @ApiProperty({ example: 9 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade!: number;

  @ApiProperty({ example: 'math' })
  @IsString()
  @MaxLength(64)
  subject!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_MAX)
  topic?: string | null;

  @ApiPropertyOptional({ enum: QUESTION_DIFFICULTIES })
  @IsOptional()
  @IsIn([...QUESTION_DIFFICULTIES])
  difficulty?: (typeof QUESTION_DIFFICULTIES)[number] | null;

  @ApiPropertyOptional({ enum: QUESTION_TYPES, isArray: true })
  @IsOptional()
  @IsArray()
  @IsIn([...QUESTION_TYPES], { each: true })
  types?: Array<(typeof QUESTION_TYPES)[number]>;

  @ApiProperty({
    example: 10,
    minimum: EXAM_QUESTIONS_MIN,
    maximum: EXAM_QUESTIONS_MAX,
  })
  @Type(() => Number)
  @IsInt()
  @Min(EXAM_QUESTIONS_MIN)
  @Max(EXAM_QUESTIONS_MAX)
  count!: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  includeAnswerKey?: boolean;

  @ApiPropertyOptional({ enum: EXAM_ACCESSES, default: 'owner' })
  @IsOptional()
  @IsIn([...EXAM_ACCESSES])
  access?: (typeof EXAM_ACCESSES)[number];

  @ApiPropertyOptional({
    nullable: true,
    minimum: EXAM_DURATION_MIN,
    maximum: EXAM_DURATION_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(EXAM_DURATION_MIN)
  @Max(EXAM_DURATION_MAX)
  durationMinutes?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;
}

export class UpdateExamDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(TITLE_MAX)
  title?: string;

  @ApiPropertyOptional({ enum: EXAM_STATUSES })
  @IsOptional()
  @IsIn([...EXAM_STATUSES])
  status?: (typeof EXAM_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeAnswerKey?: boolean;
}

export class ListExamsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(UUID_RE, { message: 'studentId must be a UUID' })
  studentId?: string;

  @ApiPropertyOptional({ enum: EXAM_STATUSES })
  @IsOptional()
  @IsIn([...EXAM_STATUSES])
  status?: (typeof EXAM_STATUSES)[number];
}

export class QuestionChoiceInputDto {
  @ApiProperty({ example: 'a' })
  @IsString()
  @MaxLength(8)
  key!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(CHOICE_TEXT_MAX)
  text!: string;
}

export class CreateQuestionDto {
  @ApiProperty({ enum: QUESTION_TYPES })
  @IsIn([...QUESTION_TYPES])
  type!: (typeof QUESTION_TYPES)[number];

  @ApiProperty({ enum: QUESTION_DIFFICULTIES })
  @IsIn([...QUESTION_DIFFICULTIES])
  difficulty!: (typeof QUESTION_DIFFICULTIES)[number];

  @ApiProperty({ example: 9 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade!: number;

  @ApiProperty({ example: 'math' })
  @IsString()
  @MaxLength(64)
  subject!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(TOPIC_MAX)
  topic!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(STEM_MAX)
  stem!: string;

  @ApiPropertyOptional({ type: [QuestionChoiceInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(CHOICES_MAX)
  @ValidateNested({ each: true })
  @Type(() => QuestionChoiceInputDto)
  choices?: QuestionChoiceInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8)
  correctKey?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(RUBRIC_MAX)
  essayRubric?: string | null;

  @ApiPropertyOptional({ example: 'authored' })
  @IsOptional()
  @IsString()
  @MaxLength(SOURCE_MAX)
  source?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @Type(() => Number)
  @IsInt()
  @Min(1300)
  @Max(1500)
  year?: number | null;

  @ApiPropertyOptional({ enum: QUESTION_VISIBILITIES, default: 'private' })
  @IsOptional()
  @IsIn([...QUESTION_VISIBILITIES])
  visibility?: (typeof QUESTION_VISIBILITIES)[number];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateQuestionDto {
  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn([...QUESTION_TYPES])
  type?: (typeof QUESTION_TYPES)[number];

  @ApiPropertyOptional({ enum: QUESTION_DIFFICULTIES })
  @IsOptional()
  @IsIn([...QUESTION_DIFFICULTIES])
  difficulty?: (typeof QUESTION_DIFFICULTIES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(TOPIC_MAX)
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(STEM_MAX)
  stem?: string;

  @ApiPropertyOptional({ type: [QuestionChoiceInputDto], nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionChoiceInputDto)
  choices?: QuestionChoiceInputDto[] | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  correctKey?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(RUBRIC_MAX)
  essayRubric?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(SOURCE_MAX)
  source?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @Type(() => Number)
  @IsInt()
  @Min(1300)
  @Max(1500)
  year?: number | null;

  @ApiPropertyOptional({ enum: QUESTION_VISIBILITIES })
  @IsOptional()
  @IsIn([...QUESTION_VISIBILITIES])
  visibility?: (typeof QUESTION_VISIBILITIES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
