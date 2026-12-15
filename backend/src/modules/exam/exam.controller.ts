import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { ExamFacade } from './application/exam.facade';
import type { ExamRecord } from './domain/exam';
import {
  ExamListResponseDto,
  ExamQuotaResponseDto,
  ExamResponseDto,
} from './dto/exam-response.dto';
import {
  CreateExamDto,
  GenerateExamDto,
  ListExamsQueryDto,
  UpdateExamDto,
} from './dto/exam.dto';
import { ExamExceptionFilter } from './exam.exception-filter';
import { serializeQuestion } from './question-bank.controller';

@ApiTags('exams')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(ExamExceptionFilter)
@Controller('exams')
export class ExamController {
  constructor(private readonly exams: ExamFacade) {}

  @Get()
  @ApiOperation({ summary: 'List exams created by the current user' })
  @ApiOkResponse({ type: ExamListResponseDto })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListExamsQueryDto) {
    const items = await this.exams.listExams(user, query);
    return { items: items.map((exam) => serializeExam(exam, user)) };
  }

  @Get('quota')
  @ApiOperation({ summary: 'Monthly exam-creation quota for the current user' })
  @ApiOkResponse({ type: ExamQuotaResponseDto })
  async quota(@CurrentUser() user: AuthUser) {
    return this.exams.getQuota(user);
  }

  @Post()
  @ApiOperation({ summary: 'Create an exam from selected question bank items' })
  @ApiCreatedResponse({ type: ExamResponseDto })
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateExamDto) {
    const exam = await this.exams.createExam(user, body);
    return serializeExam(exam, user);
  }

  @Post('generate')
  @ApiOperation({
    summary: 'Generate an exam by randomly picking from filtered bank items',
  })
  @ApiCreatedResponse({ type: ExamResponseDto })
  async generate(@CurrentUser() user: AuthUser, @Body() body: GenerateExamDto) {
    const exam = await this.exams.generateExam(user, body);
    return serializeExam(exam, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an exam with its questions' })
  @ApiOkResponse({ type: ExamResponseDto })
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const exam = await this.exams.getExam(user, id);
    return serializeExam(exam, user);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Download exam as PDF' })
  @ApiProduces('application/pdf')
  @Header('Content-Type', 'application/pdf')
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    const buffer = await this.exams.exportPdf(user, id);
    void reply
      .header(
        'Content-Disposition',
        `attachment; filename="novis-exam-${id}.pdf"`,
      )
      .send(buffer);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update exam title or status' })
  @ApiOkResponse({ type: ExamResponseDto })
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExamDto,
  ) {
    const exam = await this.exams.updateExam(user, id, body);
    return serializeExam(exam, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an exam' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.exams.deleteExam(user, id);
  }
}

export function serializeExam(exam: ExamRecord, user?: AuthUser) {
  return {
    id: exam.id,
    creatorUserId: exam.creatorUserId,
    ownerStudentId: exam.ownerStudentId,
    title: exam.title,
    grade: exam.grade,
    subject: exam.subject,
    topic: exam.topic,
    difficulty: exam.difficulty,
    status: exam.status,
    questionCount: exam.questionCount,
    includeAnswerKey: exam.includeAnswerKey,
    access: exam.access,
    durationMinutes: exam.durationMinutes,
    createdAt: exam.createdAt.toISOString(),
    updatedAt: exam.updatedAt.toISOString(),
    questions: exam.questions?.map((link) => ({
      id: link.id,
      questionId: link.questionId,
      sortOrder: link.sortOrder,
      points: link.points,
      question: serializeQuestion(link.question, user),
    })),
  };
}
