import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MessageAttachmentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  mime!: string;

  @ApiProperty()
  sizeBytes!: number;

  @ApiPropertyOptional({ nullable: true, type: String })
  signedUrl!: string | null;

  @ApiProperty({ enum: ['pending', 'ok', 'failed'] })
  ocrStatus!: string;
}

export class ChatMessageResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['user', 'assistant', 'system'] })
  role!: string;

  @ApiProperty()
  content!: string;

  @ApiPropertyOptional({ nullable: true })
  metaJson!: unknown;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty({ type: [MessageAttachmentResponseDto] })
  attachments!: MessageAttachmentResponseDto[];
}

export class ConversationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: [ChatMessageResponseDto] })
  messages!: ChatMessageResponseDto[];

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class ConversationSummaryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  preview!: string;

  @ApiProperty()
  updatedAt!: string;

  @ApiProperty()
  messageCount!: number;

  @ApiPropertyOptional({ nullable: true })
  archivedAt!: string | null;
}

export class DailyUsageResponseDto {
  @ApiProperty({ example: '2026-08-15' })
  date!: string;

  @ApiProperty()
  used!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty({ example: 'free' })
  planCode!: string;

  @ApiProperty({ enum: ['free', 'active', 'expired'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiProperty()
  expiringSoon!: boolean;
}

export class UploadedAttachmentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  mime!: string;

  @ApiProperty()
  sizeBytes!: number;

  @ApiProperty()
  signedUrl!: string;
}
