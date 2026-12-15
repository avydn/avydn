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
import { WorkspaceFacade } from './application/workspace.facade';
import type { TaskCalendarResult } from './application/get-task-calendar.use-case';
import type { ListTasksResult } from './application/list-tasks.use-case';
import { dateToDayKey } from './domain/dates';
import type { TaskRecord } from './domain/task';
import type { CalendarDay, TaskSummary } from './domain/tracking';
import {
  TaskCalendarResponseDto,
  TaskListResponseDto,
  TaskResponseDto,
} from './dto/task-response.dto';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  TaskCalendarQueryDto,
  UpdateTaskDto,
} from './dto/task.dto';
import { WorkspaceExceptionFilter } from './workspace.exception-filter';

@ApiTags('workspace')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(WorkspaceExceptionFilter)
@Controller('tasks')
export class WorkspaceController {
  constructor(private readonly workspace: WorkspaceFacade) {}

  @Get()
  @ApiOperation({
    summary: 'List educational tasks for the student or linked child',
  })
  @ApiOkResponse({ type: TaskListResponseDto })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListTasksQueryDto) {
    const result = await this.workspace.listTasks(user, query);
    return serializeList(result);
  }

  @Get('calendar')
  @ApiOperation({
    summary: 'Calendar view of tasks grouped by due date (F-WS-006)',
  })
  @ApiOkResponse({ type: TaskCalendarResponseDto })
  async calendar(
    @CurrentUser() user: AuthUser,
    @Query() query: TaskCalendarQueryDto,
  ) {
    const result = await this.workspace.getCalendar(user, query);
    return serializeCalendar(result);
  }

  @Post()
  @ApiOperation({ summary: 'Create a daily educational task' })
  @ApiCreatedResponse({ type: TaskResponseDto })
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateTaskDto) {
    const task = await this.workspace.createTask(user, body);
    return serializeTask(task);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a task by id' })
  @ApiOkResponse({ type: TaskResponseDto })
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const task = await this.workspace.getTask(user, id);
    return serializeTask(task);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a task, including status tracking' })
  @ApiOkResponse({ type: TaskResponseDto })
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTaskDto,
  ) {
    const task = await this.workspace.updateTask(user, id, body);
    return serializeTask(task);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a task' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.workspace.deleteTask(user, id);
  }
}

export function serializeTask(task: TaskRecord) {
  return {
    id: task.id,
    studentId: task.studentId,
    createdByUserId: task.createdByUserId,
    title: task.title,
    description: task.description,
    subject: task.subject,
    dueDate: dateToDayKey(task.dueDate),
    estimatedMinutes: task.estimatedMinutes,
    priority: task.priority,
    status: task.status,
    kind: task.kind,
    completedAt: task.completedAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

function serializeSummary(summary: TaskSummary) {
  return {
    overdue: summary.overdue,
    dueToday: summary.dueToday,
    dueThisWeek: summary.dueThisWeek,
    open: summary.open,
    completedThisWeek: summary.completedThisWeek,
    estimatedMinutesToday: summary.estimatedMinutesToday,
  };
}

function serializeList(result: ListTasksResult) {
  return {
    studentId: result.studentId,
    items: result.items.map(serializeTask),
    summary: serializeSummary(result.summary),
  };
}

function serializeDay(day: CalendarDay) {
  return {
    date: day.date,
    isToday: day.isToday,
    isWeekend: day.isWeekend,
    tasks: day.tasks.map(serializeTask),
  };
}

function serializeCalendar(result: TaskCalendarResult) {
  return {
    studentId: result.studentId,
    from: result.from,
    to: result.to,
    today: result.today,
    days: result.days.map(serializeDay),
    summary: serializeSummary(result.summary),
  };
}
