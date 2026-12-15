import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { EXAM_AUTOSAVE_RATE_LIMIT } from '../../common/http/rate-limit';
import { ExamFacade } from './application/exam.facade';
import { serializeExamForAttempt } from './application/serialize-exam-attempt';
import {
  ListAttemptsQueryDto,
  SaveAttemptAnswersDto,
  StudentExamAnalyticsQueryDto,
} from './dto/exam-attempt.dto';
import {
  ExamAnalysisResponseDto,
  ExamAttemptListResponseDto,
  ExamAttemptResponseDto,
  ExamResultResponseDto,
  ExamSavedAnswersResponseDto,
  StudentExamAnalyticsResponseDto,
} from './dto/exam-attempt-response.dto';
import { ExamExceptionFilter } from './exam.exception-filter';

@ApiTags('exam-attempts')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(ExamExceptionFilter)
@Controller('exams')
export class ExamAttemptsController {
  constructor(private readonly exams: ExamFacade) {}

  @Post(':id/attempts')
  @ApiOperation({
    summary: 'Start an attempt (200 when an unfinished attempt already exists)',
  })
  @ApiCreatedResponse({ type: ExamAttemptResponseDto })
  async start(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { view, created } = await this.exams.startAttemptView(user, id);
    void reply.code(created ? 201 : 200).send(view);
  }

  @Get('available')
  @ApiOperation({
    summary: 'Ready exams the student may take (no answer keys)',
  })
  @ApiOkResponse({ type: [ExamAttemptResponseDto] })
  async available(@CurrentUser() user: AuthUser) {
    const exams = await this.exams.listAvailableExams(user);
    return { items: exams.map(serializeExamForAttempt) };
  }

  @Get('attempts/:attemptId')
  @ApiOperation({
    summary: 'Get an in-progress attempt without the answer key',
  })
  @ApiOkResponse({ type: ExamAttemptResponseDto })
  getAttempt(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ) {
    return this.exams.getAttemptView(user, attemptId);
  }

  @Patch('attempts/:attemptId')
  @Throttle({
    default: {
      limit: EXAM_AUTOSAVE_RATE_LIMIT.limit,
      ttl: EXAM_AUTOSAVE_RATE_LIMIT.ttl,
    },
  })
  @ApiOperation({
    summary: 'Autosave answers while the attempt is in progress',
  })
  @ApiOkResponse({ type: ExamSavedAnswersResponseDto })
  saveAnswers(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: SaveAttemptAnswersDto,
  ) {
    return this.exams.saveAnswers(user, attemptId, body.answers);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Submit and grade an attempt (idempotent)' })
  @ApiOkResponse({ type: ExamResultResponseDto })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ) {
    return this.exams.submitAttemptView(user, attemptId);
  }

  @Get('attempts/:attemptId/result')
  @ApiOperation({ summary: 'Get the graded result, including the answer key' })
  @ApiOkResponse({ type: ExamResultResponseDto })
  getResult(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ) {
    return this.exams.getResultView(user, attemptId);
  }

  @Get(':id/attempts')
  @ApiOperation({ summary: 'List exam participants (creator or staff only)' })
  @ApiOkResponse({ type: ExamAttemptListResponseDto })
  listAttempts(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListAttemptsQueryDto,
  ) {
    return this.exams.listAttempts(user, id, query.page, query.pageSize);
  }

  @Get(':id/analysis')
  @ApiOperation({ summary: 'Per-question analysis for the exam creator' })
  @ApiOkResponse({ type: ExamAnalysisResponseDto })
  analysis(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.exams.getAnalysis(user, id);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Student exam analytics (self or linked child)' })
  @ApiOkResponse({ type: StudentExamAnalyticsResponseDto })
  studentAnalytics(
    @CurrentUser() user: AuthUser,
    @Query() query: StudentExamAnalyticsQueryDto,
  ) {
    return this.exams.getStudentAnalytics(user, query);
  }
}
