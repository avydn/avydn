import { ApiProperty } from '@nestjs/swagger';

export class DirectMessageResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  senderId!: string;

  @ApiProperty()
  content!: string;

  @ApiProperty()
  createdAt!: string;
}

export class ThreadParticipantResponseDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty({ enum: ['student', 'support', 'teacher'] })
  role!: string;

  @ApiProperty()
  displayName!: string;
}

export class ThreadSummaryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  lastMessageAt!: string;

  @ApiProperty()
  unreadCount!: number;

  @ApiProperty()
  preview!: string;

  @ApiProperty({ type: [ThreadParticipantResponseDto] })
  participants!: ThreadParticipantResponseDto[];
}
