import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { WIDGET_IDS } from '../domain/dashboard-prefs';

export class DashboardWidgetPrefDto {
  @ApiProperty({ enum: WIDGET_IDS, example: 'greeting' })
  @IsString()
  @MaxLength(40)
  id!: string;

  @ApiProperty()
  @IsBoolean()
  visible!: boolean;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  order!: number;
}

export class UpdateDashboardPrefsDto {
  @ApiProperty({ type: [DashboardWidgetPrefDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardWidgetPrefDto)
  widgets!: DashboardWidgetPrefDto[];
}

export class DashboardPrefsResponseDto {
  @ApiProperty({ enum: [1] })
  version!: number;

  @ApiProperty({ type: [DashboardWidgetPrefDto] })
  widgets!: DashboardWidgetPrefDto[];
}
