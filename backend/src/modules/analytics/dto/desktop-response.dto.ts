import { ApiProperty } from '@nestjs/swagger';
import { WIDGET_IDS } from '../domain/dashboard-prefs';

export class DesktopStudentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'آوا محمدی' })
  fullName!: string;

  @ApiProperty({ nullable: true })
  grade!: number | null;

  @ApiProperty({ nullable: true })
  track!: string | null;
}

export class DesktopResponseDto {
  @ApiProperty({ type: DesktopStudentDto })
  student!: DesktopStudentDto;

  @ApiProperty({ description: 'Normalized widget order and visibility' })
  prefs!: object;

  @ApiProperty({
    description:
      'Widget payloads. Null sections have availability="unavailable"; future-phase sections are null/empty and never contain invented data.',
  })
  widgets!: object;

  @ApiProperty({
    description: 'Per-widget source health, used to show a single-widget retry',
    enum: WIDGET_IDS,
    type: Object,
  })
  availability!: Record<string, 'ok' | 'unavailable'>;

  @ApiProperty({ format: 'date-time' })
  generatedAt!: string;
}
