import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { AnalyticsFacade } from './application/analytics.facade';
import { AnalyticsExceptionFilter } from './analytics.exception-filter';
import type { ProgressDashboard } from './domain/build-progress';
import {
  DashboardPrefsResponseDto,
  UpdateDashboardPrefsDto,
} from './dto/dashboard-prefs.dto';
import { DesktopResponseDto } from './dto/desktop-response.dto';
import {
  ParentDashboardResponseDto,
  StudentDashboardResponseDto,
} from './dto/dashboard-response.dto';

@ApiTags('analytics')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(AnalyticsExceptionFilter)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly analytics: AnalyticsFacade) {}

  @Get('student')
  @ApiOperation({ summary: 'Student progress dashboard' })
  @ApiOkResponse({ type: StudentDashboardResponseDto })
  async student(@CurrentUser() user: AuthUser) {
    const dashboard = await this.analytics.getStudentDashboard(user);
    return serializeStudent(dashboard);
  }

  @Get('parent/:studentId')
  @ApiOperation({ summary: 'Parent dashboard for a linked child' })
  @ApiOkResponse({ type: ParentDashboardResponseDto })
  async parent(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    const dashboard = await this.analytics.getParentDashboard(user, studentId);
    return serializeParent(user.id, dashboard);
  }

  @Get('student/estimate')
  @ApiOperation({ summary: 'Non-official rank and score estimate' })
  async estimate(@CurrentUser() user: AuthUser) {
    return this.analytics.estimateRank(user);
  }

  @Get('desktop')
  @ApiOperation({
    summary: 'One aggregate payload for the student widget home',
    description:
      'Each widget source is settled independently; availability marks sources that could not be loaded. Widgets from later phases are null and marked unavailable.',
  })
  @ApiOkResponse({ type: DesktopResponseDto })
  desktop(@CurrentUser() user: AuthUser) {
    return this.analytics.getDesktop(user);
  }

  @Get('prefs')
  @ApiOperation({ summary: 'Student widget preferences for the home desktop' })
  @ApiOkResponse({ type: DashboardPrefsResponseDto })
  prefs(@CurrentUser() user: AuthUser) {
    return this.analytics.getDashboardPrefs(user);
  }

  @Put('prefs')
  @ApiOperation({ summary: 'Replace the student widget preferences' })
  @ApiOkResponse({ type: DashboardPrefsResponseDto })
  updatePrefs(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateDashboardPrefsDto,
  ) {
    return this.analytics.updateDashboardPrefs(user, body);
  }
}

function serializeShared(dashboard: ProgressDashboard) {
  return {
    studentId: dashboard.studentId,
    grade: dashboard.grade ?? undefined,
    streakDays: dashboard.streakDays,
    questionsThisWeek: dashboard.questionsThisWeek,
    overallScore: dashboard.overallScore,
    peerOverallAverage: dashboard.peerOverallAverage,
    weeklyDelta: dashboard.weeklyDelta,
    subjectScores: dashboard.subjectScores,
    weeklyTrend: dashboard.weeklyTrend,
    weakTopics: dashboard.weakTopics,
    strongTopics: dashboard.strongTopics,
    studyPlan: dashboard.studyPlan,
    recentActivity: dashboard.recentActivity,
    examPerformance: dashboard.examPerformance,
    generatedAt: dashboard.generatedAt,
  };
}

function serializeStudent(dashboard: ProgressDashboard) {
  return serializeShared(dashboard);
}

function serializeParent(parentId: string, dashboard: ProgressDashboard) {
  return {
    ...serializeShared(dashboard),
    parentId,
    child: {
      id: dashboard.studentId,
      fullName: dashboard.fullName,
      grade: dashboard.grade ?? undefined,
      inviteCode: dashboard.inviteCode,
    },
    alerts: dashboard.alerts,
    weeklyReport: dashboard.weeklyReport,
    checkInQuestions: dashboard.checkInQuestions,
  };
}
