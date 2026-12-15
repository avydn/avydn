import { IsInt, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateStudyTargetDto {
  @ApiProperty({
    minimum: 60,
    maximum: 10_080,
    description: 'هدف مطالعه هفتگی به دقیقه',
  })
  @IsInt()
  @Min(60)
  @Max(10_080)
  weeklyStudyTargetMinutes!: number;
}

export class StudyTargetResponseDto {
  @ApiProperty({ nullable: true })
  weeklyStudyTargetMinutes!: number | null;
}
