import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export class ReportCardQueryDto {
  @ApiPropertyOptional({ example: '2026-09-12' })
  @IsOptional()
  @Matches(DAY_KEY, { message: 'تاریخ باید YYYY-MM-DD باشد' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-10' })
  @IsOptional()
  @Matches(DAY_KEY, { message: 'تاریخ باید YYYY-MM-DD باشد' })
  to?: string;
}
