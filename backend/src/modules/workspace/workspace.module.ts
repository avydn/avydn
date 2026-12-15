import { Module } from '@nestjs/common';
import { AuthGuard } from '../../common/auth';
import { ProfileModule } from '../profile/profile.module';
import { CreateStudySessionUseCase } from './application/create-study-session.use-case';
import {
  ApplyStudyPlanUseCase,
  CreateStudyPlanDraftUseCase,
  DeleteStudyPlanUseCase,
  GetStudyPlanUseCase,
  ListStudyPlansUseCase,
  UpdateStudyPlanDraftUseCase,
} from './application/study-plan.use-cases';
import { CreateTaskUseCase } from './application/create-task.use-case';
import { DeleteStudySessionUseCase } from './application/delete-study-session.use-case';
import { DeleteTaskUseCase } from './application/delete-task.use-case';
import { GetStudyStatsUseCase } from './application/get-study-stats.use-case';
import { GetTaskCalendarUseCase } from './application/get-task-calendar.use-case';
import { GetTaskUseCase } from './application/get-task.use-case';
import { ListStudySessionsUseCase } from './application/list-study-sessions.use-case';
import { ListTasksUseCase } from './application/list-tasks.use-case';
import { UpdateStudySessionUseCase } from './application/update-study-session.use-case';
import { UpdateTaskUseCase } from './application/update-task.use-case';
import { WorkspaceFacade } from './application/workspace.facade';
import { STUDY_PLAN_REPOSITORY } from './infrastructure/persistence/study-plan.repository';
import { PrismaStudyPlanRepository } from './infrastructure/persistence/prisma-study-plan.repository';
import { STUDY_SESSION_REPOSITORY } from './infrastructure/persistence/study-session.repository';
import { PrismaStudySessionRepository } from './infrastructure/persistence/prisma-study-session.repository';
import { TASK_REPOSITORY } from './infrastructure/persistence/task.repository';
import { PrismaTaskRepository } from './infrastructure/persistence/prisma-task.repository';
import { StudyController } from './study.controller';
import { WorkspaceController } from './workspace.controller';

@Module({
  imports: [ProfileModule],
  controllers: [WorkspaceController, StudyController],
  providers: [
    AuthGuard,
    {
      provide: TASK_REPOSITORY,
      useClass: PrismaTaskRepository,
    },
    {
      provide: STUDY_SESSION_REPOSITORY,
      useClass: PrismaStudySessionRepository,
    },
    {
      provide: STUDY_PLAN_REPOSITORY,
      useClass: PrismaStudyPlanRepository,
    },
    CreateTaskUseCase,
    ListTasksUseCase,
    GetTaskUseCase,
    UpdateTaskUseCase,
    DeleteTaskUseCase,
    GetTaskCalendarUseCase,
    CreateStudySessionUseCase,
    UpdateStudySessionUseCase,
    DeleteStudySessionUseCase,
    ListStudySessionsUseCase,
    GetStudyStatsUseCase,
    CreateStudyPlanDraftUseCase,
    ListStudyPlansUseCase,
    GetStudyPlanUseCase,
    UpdateStudyPlanDraftUseCase,
    ApplyStudyPlanUseCase,
    DeleteStudyPlanUseCase,
    WorkspaceFacade,
  ],
  exports: [WorkspaceFacade],
})
export class WorkspaceModule {}
