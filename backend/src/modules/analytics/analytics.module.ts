import { forwardRef, Module } from '@nestjs/common';
import { AuthGuard } from '../../common/auth';
import { AiTutorModule } from '../ai-tutor/ai-tutor.module';
import { ExamModule } from '../exam/exam.module';
import { MessagingModule } from '../messaging/messaging.module';
import { ProfileModule } from '../profile/profile.module';
import { WorkspaceFacade } from '../workspace/application/workspace.facade';
import { WorkspaceModule } from '../workspace/workspace.module';
import { AnalyticsFacade } from './application/analytics.facade';
import { AssembleProgressUseCase } from './application/assemble-progress.use-case';
import { GetDashboardPrefsUseCase } from './application/get-dashboard-prefs.use-case';
import { GetDesktopUseCase } from './application/get-desktop.use-case';
import { GetParentDashboardUseCase } from './application/get-parent-dashboard.use-case';
import { GetStudentDashboardUseCase } from './application/get-student-dashboard.use-case';
import { EstimateRankUseCase } from './application/estimate-rank.use-case';
import { GenerateStudyPlanUseCase } from './application/planner/generate-study-plan.use-case';
import { GetReportCardUseCase } from './application/get-report-card.use-case';
import {
  PLANNER_TOOLS,
  createPlannerTools,
} from './application/planner/planner-tools';
import { GetWeeklyReportPdfUseCase } from './application/get-weekly-report-pdf.use-case';
import { UpdateDashboardPrefsUseCase } from './application/update-dashboard-prefs.use-case';
import { DashboardController } from './dashboard.controller';
import { DASHBOARD_PREFS_REPOSITORY } from './infrastructure/persistence/dashboard-prefs.repository';
import { RANK_BENCHMARK_REPOSITORY } from './infrastructure/persistence/rank-benchmark.repository';
import { PrismaRankBenchmarkRepository } from './infrastructure/persistence/prisma-rank-benchmark.repository';
import { PrismaDashboardPrefsRepository } from './infrastructure/persistence/prisma-dashboard-prefs.repository';
import { ReportsController } from './reports.controller';
import { StudyPlanController } from './study-plan.controller';

@Module({
  imports: [
    ProfileModule,
    forwardRef(() => AiTutorModule),
    WorkspaceModule,
    ExamModule,
    MessagingModule,
  ],
  controllers: [DashboardController, ReportsController, StudyPlanController],
  providers: [
    AuthGuard,
    AssembleProgressUseCase,
    GetStudentDashboardUseCase,
    GetParentDashboardUseCase,
    GetWeeklyReportPdfUseCase,
    GetDashboardPrefsUseCase,
    GetDesktopUseCase,
    UpdateDashboardPrefsUseCase,
    GenerateStudyPlanUseCase,
    EstimateRankUseCase,
    GetReportCardUseCase,
    {
      provide: PLANNER_TOOLS,
      inject: [WorkspaceFacade],
      useFactory: (workspace: WorkspaceFacade) =>
        createPlannerTools({ workspace }),
    },
    {
      provide: DASHBOARD_PREFS_REPOSITORY,
      useClass: PrismaDashboardPrefsRepository,
    },
    {
      provide: RANK_BENCHMARK_REPOSITORY,
      useClass: PrismaRankBenchmarkRepository,
    },
    AnalyticsFacade,
  ],
  exports: [AnalyticsFacade],
})
export class AnalyticsModule {}
