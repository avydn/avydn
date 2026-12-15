import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubjectScoreResponseDto {
  @ApiProperty()
  subject!: string;

  @ApiProperty()
  score!: number;

  @ApiProperty()
  peerAverage!: number;
}

export class WeeklyPointResponseDto {
  @ApiProperty()
  weekLabel!: string;

  @ApiProperty()
  score!: number;

  @ApiProperty()
  peerAverage!: number;
}

export class TopicMasteryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  topic!: string;

  @ApiProperty()
  mastery!: number;

  @ApiProperty({ enum: ['up', 'down', 'flat'] })
  trend!: 'up' | 'down' | 'flat';

  @ApiProperty()
  suggestion!: string;

  @ApiProperty()
  chatPrompt!: string;
}

export class StudyFocusResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  durationMinutes!: number;

  @ApiProperty()
  reason!: string;
}

export class ActivityItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['chat', 'quiz', 'review'] })
  type!: 'chat' | 'quiz' | 'review';

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional()
  subject?: string;

  @ApiProperty()
  at!: string;

  @ApiPropertyOptional()
  href?: string;
}

export class LinkedChildResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  fullName!: string;

  @ApiPropertyOptional()
  grade?: number;

  @ApiProperty()
  inviteCode!: string;
}

export class ParentAlertResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['info', 'attention', 'urgent'] })
  severity!: 'info' | 'attention' | 'urgent';

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiPropertyOptional()
  subject?: string;

  @ApiProperty()
  at!: string;
}

export class WeeklyReportResponseDto {
  @ApiProperty()
  weekLabel!: string;

  @ApiProperty()
  summary!: string;

  @ApiProperty({ type: [String] })
  highlights!: string[];

  @ApiProperty({ type: [String] })
  focusAreas!: string[];

  @ApiProperty()
  fileName!: string;
}

export class CheckInQuestionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  question!: string;

  @ApiProperty()
  hint!: string;

  @ApiPropertyOptional()
  relatedSubject?: string;
}

export class StudentDashboardResponseDto {
  @ApiProperty()
  studentId!: string;

  @ApiPropertyOptional()
  grade?: number;

  @ApiProperty()
  streakDays!: number;

  @ApiProperty()
  questionsThisWeek!: number;

  @ApiProperty()
  overallScore!: number;

  @ApiProperty()
  peerOverallAverage!: number;

  @ApiProperty()
  weeklyDelta!: number;

  @ApiProperty({ type: [SubjectScoreResponseDto] })
  subjectScores!: SubjectScoreResponseDto[];

  @ApiProperty({ type: [WeeklyPointResponseDto] })
  weeklyTrend!: WeeklyPointResponseDto[];

  @ApiProperty({ type: [TopicMasteryResponseDto] })
  weakTopics!: TopicMasteryResponseDto[];

  @ApiProperty({ type: [TopicMasteryResponseDto] })
  strongTopics!: TopicMasteryResponseDto[];

  @ApiProperty({ type: [StudyFocusResponseDto] })
  studyPlan!: StudyFocusResponseDto[];

  @ApiProperty({ type: [ActivityItemResponseDto] })
  recentActivity!: ActivityItemResponseDto[];

  @ApiProperty()
  generatedAt!: string;
}

export class ParentDashboardResponseDto extends StudentDashboardResponseDto {
  @ApiProperty()
  parentId!: string;

  @ApiProperty({ type: LinkedChildResponseDto })
  child!: LinkedChildResponseDto;

  @ApiProperty({ type: [ParentAlertResponseDto] })
  alerts!: ParentAlertResponseDto[];

  @ApiProperty({ type: WeeklyReportResponseDto })
  weeklyReport!: WeeklyReportResponseDto;

  @ApiProperty({ type: [CheckInQuestionResponseDto] })
  checkInQuestions!: CheckInQuestionResponseDto[];
}
