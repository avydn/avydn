import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StudyPlanItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  day!: string;

  @ApiProperty()
  subject!: string;

  @ApiPropertyOptional({ nullable: true })
  topic!: string | null;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  durationMinutes!: number;

  @ApiProperty()
  kind!: string;

  @ApiPropertyOptional({ nullable: true })
  taskId!: string | null;

  @ApiProperty()
  sortOrder!: number;
}

export class StudyPlanResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  weekStart!: string;

  @ApiProperty({ enum: ['draft', 'active', 'archived'] })
  status!: string;

  @ApiProperty({ enum: ['agent', 'manual'] })
  origin!: string;

  @ApiPropertyOptional({ nullable: true })
  rationale!: string | null;

  @ApiProperty({ type: [StudyPlanItemResponseDto] })
  items!: StudyPlanItemResponseDto[];

  @ApiPropertyOptional({ nullable: true })
  modelMeta!: Record<string, unknown> | null;
}

export class GenerateStudyPlanResponseDto extends StudyPlanResponseDto {
  @ApiProperty()
  fallback!: boolean;
}
