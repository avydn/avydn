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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { AnalyticsExceptionFilter } from './analytics.exception-filter';
import { WorkspaceExceptionFilter } from '../workspace/workspace.exception-filter';
import { WorkspaceFacade } from '../workspace/application/workspace.facade';
import { GenerateStudyPlanUseCase } from './application/planner/generate-study-plan.use-case';
import {
  GenerateStudyPlanDto,
  ListStudyPlansQueryDto,
  UpdateStudyPlanDto,
} from './dto/study-plan.dto';
import {
  GenerateStudyPlanResponseDto,
  StudyPlanResponseDto,
} from './dto/study-plan-response.dto';
import type { StudyPlanRecord } from '../workspace/domain/study-plan';

@ApiTags('study-plans')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(AnalyticsExceptionFilter, WorkspaceExceptionFilter)
@Controller('study/plans')
export class StudyPlanController {
  constructor(
    private readonly workspace: WorkspaceFacade,
    private readonly generate: GenerateStudyPlanUseCase,
  ) {}

  @Post('generate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Generate a weekly study plan draft from real signals',
  })
  @ApiOkResponse({ type: GenerateStudyPlanResponseDto })
  async generatePlan(
    @CurrentUser() user: AuthUser,
    @Body() body: GenerateStudyPlanDto,
  ) {
    const result = await this.generate.execute(user, {
      weekStart: body.weekStart,
      dailyMinutes: body.dailyMinutes,
      daysOff: body.daysOff,
      focusSubjects: body.focusSubjects,
      preferences: body.preferences,
    });
    return { ...serializePlan(result.plan), fallback: result.fallback };
  }

  @Get()
  @ApiOperation({ summary: 'List study plans' })
  @ApiOkResponse({ type: [StudyPlanResponseDto] })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListStudyPlansQueryDto,
  ) {
    const plans = await this.workspace.listPlans(user, query.status);
    return plans.map(serializePlan);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one study plan' })
  @ApiOkResponse({ type: StudyPlanResponseDto })
  async getOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return serializePlan(await this.workspace.getPlan(user, id));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a draft study plan' })
  @ApiOkResponse({ type: StudyPlanResponseDto })
  async patch(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStudyPlanDto,
  ) {
    return serializePlan(await this.workspace.updatePlanDraft(user, id, body));
  }

  @Post(':id/apply')
  @HttpCode(200)
  @ApiOperation({ summary: 'Apply a draft plan as tasks (idempotent)' })
  @ApiOkResponse({ type: StudyPlanResponseDto })
  async apply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return serializePlan(await this.workspace.applyPlan(user, id));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.workspace.deletePlan(user, id);
  }
}

export function serializePlan(plan: StudyPlanRecord) {
  return {
    id: plan.id,
    title: plan.title,
    weekStart: plan.weekStart,
    status: plan.status,
    origin: plan.origin,
    rationale: plan.rationale,
    modelMeta: plan.modelMeta,
    items: plan.items.map((item) => ({
      id: item.id,
      day: item.day,
      subject: item.subject,
      topic: item.topic,
      title: item.title,
      durationMinutes: item.durationMinutes,
      kind: item.kind,
      taskId: item.taskId,
      sortOrder: item.sortOrder,
    })),
  };
}
