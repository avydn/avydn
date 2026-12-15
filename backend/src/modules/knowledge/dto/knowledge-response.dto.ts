import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class KnowledgeDocumentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  subject!: string;

  @ApiPropertyOptional({ nullable: true })
  grade!: number | null;

  @ApiPropertyOptional({ nullable: true })
  track!: string | null;

  @ApiProperty()
  sourceType!: string;

  @ApiProperty({ enum: ['pending', 'processing', 'ready', 'failed'] })
  status!: string;

  @ApiProperty()
  chunkCount!: number;

  @ApiPropertyOptional({ nullable: true })
  errorMessage!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class KnowledgeCitationDto {
  @ApiProperty()
  documentId!: string;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  page!: number | null;

  @ApiProperty()
  score!: number;
}

export class KnowledgeSearchResponseDto {
  @ApiProperty({ type: [KnowledgeCitationDto] })
  citations!: KnowledgeCitationDto[];

  @ApiProperty({ type: [String] })
  contents!: string[];

  @ApiProperty()
  disabled!: boolean;
}
