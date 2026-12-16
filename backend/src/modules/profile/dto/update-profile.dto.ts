import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ACADEMIC_TRACKS } from '../domain/profile.types';

class NotificationPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  email?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  sms?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  push?: boolean;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'آوا محمدی' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ example: '09120000001', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional({ example: 'fa' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(8)
  locale?: string;

  @ApiPropertyOptional({ type: NotificationPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notifications?: NotificationPreferencesDto;

  @ApiPropertyOptional({ minimum: 1, maximum: 12, example: 9 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  grade?: number;

  @ApiPropertyOptional({
    enum: ACADEMIC_TRACKS,
    nullable: true,
    example: 'math-physics',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsIn([...ACADEMIC_TRACKS])
  track?: (typeof ACADEMIC_TRACKS)[number] | null;

  @ApiPropertyOptional({ type: [String], example: ['math', 'science'] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  subjects?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  schoolName?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 2012 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  birthYear?: number | null;

  @ApiPropertyOptional({ example: 'NOVIS-9A2K4B8C' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  childInviteCode?: string;
}
