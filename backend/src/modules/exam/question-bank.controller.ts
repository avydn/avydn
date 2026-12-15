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
import { ExamFacade } from './application/exam.facade';
import {
  canEditQuestion,
  canSeeQuestionAnswerKey,
} from './domain/question-access';
import type { QuestionBankRecord } from './domain/question';
import {
  QuestionBankItemDto,
  QuestionBankListResponseDto,
  TopicsResponseDto,
} from './dto/exam-response.dto';
import {
  CreateQuestionDto,
  ListQuestionBankQueryDto,
  ListTopicsQueryDto,
  UpdateQuestionDto,
} from './dto/exam.dto';
import { ExamExceptionFilter } from './exam.exception-filter';

@ApiTags('question-bank')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(ExamExceptionFilter)
@Controller('question-bank')
export class QuestionBankController {
  constructor(private readonly exams: ExamFacade) {}

  @Get()
  @ApiOperation({ summary: 'Browse the question bank with filters' })
  @ApiOkResponse({ type: QuestionBankListResponseDto })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListQuestionBankQueryDto,
  ) {
    const result = await this.exams.listQuestionBank(user, query);
    return {
      items: result.items.map((item) => serializeQuestion(item, user)),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  }

  @Get('topics')
  @ApiOperation({ summary: 'List distinct topics in the question bank' })
  @ApiOkResponse({ type: TopicsResponseDto })
  async topics(
    @CurrentUser() user: AuthUser,
    @Query() query: ListTopicsQueryDto,
  ) {
    const topics = await this.exams.listTopics(
      user,
      query.grade,
      query.subject,
    );
    return { topics };
  }

  @Post()
  @ApiOperation({ summary: 'Create a question (teachers and admins)' })
  @ApiCreatedResponse({ type: QuestionBankItemDto })
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateQuestionDto) {
    const item = await this.exams.createQuestion(user, body);
    return serializeQuestion(item, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one question bank item' })
  @ApiOkResponse({ type: QuestionBankItemDto })
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const item = await this.exams.getQuestion(user, id);
    return serializeQuestion(item, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a question the caller may edit' })
  @ApiOkResponse({ type: QuestionBankItemDto })
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateQuestionDto,
  ) {
    const item = await this.exams.updateQuestion(user, id, body);
    return serializeQuestion(item, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an unused question' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.exams.deleteQuestion(user, id);
  }
}

export function serializeQuestion(item: QuestionBankRecord, user?: AuthUser) {
  // Answer keys never leave this serializer for learners (#13): only staff
  // roles or a caller who may edit the question see them. Deny by default
  // when no user is supplied. Exam-detail responses reuse this function, so
  // both surfaces share this single decision.
  const showAnswerKey = user ? canSeeQuestionAnswerKey(user, item) : false;
  return {
    id: item.id,
    type: item.type,
    difficulty: item.difficulty,
    grade: item.grade,
    subject: item.subject,
    topic: item.topic,
    stem: item.stem,
    choices: item.choices,
    correctKey: showAnswerKey ? item.correctKey : null,
    essayRubric: showAnswerKey ? item.essayRubric : null,
    source: item.source,
    year: item.year,
    ownerUserId: item.ownerUserId,
    visibility: item.visibility,
    isActive: item.isActive,
    canEdit: user ? canEditQuestion(user, item) : false,
  };
}
