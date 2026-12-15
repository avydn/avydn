import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { SUBJECT_IDS } from '../domain/subjects';

export class CreateConversationDto {
  @ApiProperty({ example: 'math' })
  @IsString()
  @IsIn([...SUBJECT_IDS])
  subject!: string;

  @ApiPropertyOptional({ example: 'معادله درجه دو رو چطور حل کنم؟' })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  firstMessage?: string;
}

export class SendMessageDto {
  @ApiPropertyOptional({ example: 'نمی‌دانم مجهول چیست.' })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentIds?: string[];
}
