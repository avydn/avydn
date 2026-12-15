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

  @ApiProperty({ enum: ['pending', 'processing', 'ok', 'failed'] })
  ocrStatus!: string;

  @ApiProperty()
  ocrAttempts!: number;

  @ApiPropertyOptional({ nullable: true, type: String })
  ocrErrorCode!: string | null;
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

  @ApiProperty({ enum: ['pending', 'processing', 'ok', 'failed'] })
  ocrStatus!: string;

  @ApiProperty()
  ocrAttempts!: number;
}

export class OcrStatusResponseDto {
  @ApiProperty()
  attachmentId!: string;

  @ApiProperty()
  conversationId!: string;

  @ApiProperty({ enum: ['pending', 'processing', 'ok', 'failed'] })
  status!: string;

  @ApiProperty()
  attempts!: number;

  @ApiPropertyOptional({ nullable: true, type: String })
  errorCode!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  jobId!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  startedAt!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  finishedAt!: string | null;

  @ApiProperty()
  createdAt!: string;
}
