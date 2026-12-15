import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import type { StudySessionRecord } from './domain/study-session';
import type { StudySessionMutationResult } from './application/create-study-session.use-case';
import {
  CreateStudySessionDto,
  ListStudySessionsQueryDto,
  StudyStatsQueryDto,
  UpdateStudySessionDto,
} from './dto/study.dto';
import {
  StudySessionListResponseDto,
  StudySessionMutationResponseDto,
  StudyStatsResponseDto,
} from './dto/study-response.dto';
import { WorkspaceExceptionFilter } from './workspace.exception-filter';
import { WorkspaceFacade } from './application/workspace.facade';

@ApiTags('study')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(WorkspaceExceptionFilter)
@Controller('study')
export class StudyController {
  constructor(private readonly workspace: WorkspaceFacade) {}

  @Post('sessions')
  @ApiOperation({
    summary: 'Log a study session (manual, timer or pomodoro)',
    description:
      'End time and duration may be supplied together only when they agree within one minute. Overlaps are allowed and reported via overlapWarning.',
  })
  @ApiCreatedResponse({ type: StudySessionMutationResponseDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateStudySessionDto,
  ) {
    return serializeMutation(
      await this.workspace.createStudySession(user, body),
    );
  }

  @Get('sessions')
  @ApiOperation({
    summary: 'List study sessions in an inclusive Asia/Tehran day range',
  })
  @ApiOkResponse({ type: StudySessionListResponseDto })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListStudySessionsQueryDto,
  ) {
    const result = await this.workspace.listStudySessions(user, query);
    return {
      items: result.items.map(serializeSession),
      page: result.page,
      pageSize: result.pageSize,
      total: result.total,
      totalMinutes: result.totalMinutes,
      from: result.from,
      to: result.to,
    };
  }

  @Patch('sessions/:id')
  @ApiOperation({ summary: 'Update one of the student’s own sessions' })
  @ApiOkResponse({ type: StudySessionMutationResponseDto })
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStudySessionDto,
  ) {
    return serializeMutation(
      await this.workspace.updateStudySession(user, id, body),
    );
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete one of the student’s own sessions' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.workspace.deleteStudySession(user, id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Weekly or monthly study statistics' })
  @ApiOkResponse({ type: StudyStatsResponseDto })
  stats(@CurrentUser() user: AuthUser, @Query() query: StudyStatsQueryDto) {
    return this.workspace.getStudyStats(user, query.range ?? 'week');
  }
}

export function serializeSession(session: StudySessionRecord) {
  return {
    id: session.id,
    studentId: session.studentId,
    subject: session.subject,
    topic: session.topic,
    taskId: session.taskId,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    durationMinutes: session.durationMinutes,
    focusScore: session.focusScore,
    source: session.source,
    note: session.note,
    createdAt: session.createdAt.toISOString(),
  };
}

function serializeMutation(result: StudySessionMutationResult) {
  return {
    session: serializeSession(result.session),
    overlapWarning: result.overlapWarning,
  };
}
