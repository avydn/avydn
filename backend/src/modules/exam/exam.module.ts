import { Module } from '@nestjs/common';
import { AuthGuard } from '../../common/auth';
import { BillingModule } from '../billing/billing.module';
import { ProfileModule } from '../profile/profile.module';
import { ConsumeExamQuotaUseCase } from './application/consume-exam-quota';
import { CreateExamUseCase } from './application/create-exam.use-case';
import { ExamFacade } from './application/exam.facade';
import { ExportExamPdfUseCase } from './application/export-exam-pdf.use-case';
import { GetExamAnalysisUseCase } from './application/get-exam-analysis.use-case';
import { GetExamAttemptUseCase } from './application/get-exam-attempt.use-case';
import { GetExamSignalsUseCase } from './application/get-exam-signals.use-case';
import { GetExamResultUseCase } from './application/get-exam-result.use-case';
import { GetStudentExamAnalyticsUseCase } from './application/get-student-exam-analytics.use-case';
import { GenerateExamUseCase } from './application/generate-exam.use-case';
import {
  DeleteExamUseCase,
  GetExamUseCase,
  ListExamsUseCase,
  UpdateExamUseCase,
} from './application/list-exams.use-case';
import { ListExamAttemptsUseCase } from './application/list-exam-attempts.use-case';
import { SaveAttemptAnswersUseCase } from './application/save-attempt-answers.use-case';
import { StartExamAttemptUseCase } from './application/start-exam-attempt.use-case';
import { SubmitExamAttemptUseCase } from './application/submit-exam-attempt.use-case';
import {
  ListQuestionBankUseCase,
  ListTopicsUseCase,
} from './application/list-question-bank.use-case';
import {
  CreateQuestionUseCase,
  DeleteQuestionUseCase,
  GetQuestionUseCase,
  UpdateQuestionUseCase,
} from './application/manage-question-bank.use-case';
import { ExamAttemptsController } from './exam-attempts.controller';
import { ExamController } from './exam.controller';
import { EXAM_ATTEMPT_REPOSITORY } from './infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_QUOTA_REPOSITORY,
  EXAM_REPOSITORY,
} from './infrastructure/persistence/exam.repository';
import { PrismaExamAttemptRepository } from './infrastructure/persistence/prisma-exam-attempt.repository';
import {
  PrismaExamQuotaRepository,
  PrismaExamRepository,
} from './infrastructure/persistence/prisma-exam.repository';
import { PrismaQuestionBankRepository } from './infrastructure/persistence/prisma-question-bank.repository';
import { QUESTION_BANK_REPOSITORY } from './infrastructure/persistence/question-bank.repository';
import { QuestionBankController } from './question-bank.controller';

@Module({
  imports: [ProfileModule, BillingModule],
  // Attempt routes registered first: /exams/attempts/:id must not be
  // shadowed by /exams/:id or /exams/:id/attempts.
  controllers: [QuestionBankController, ExamAttemptsController, ExamController],
  providers: [
    AuthGuard,
    {
      provide: QUESTION_BANK_REPOSITORY,
      useClass: PrismaQuestionBankRepository,
    },
    {
      provide: EXAM_REPOSITORY,
      useClass: PrismaExamRepository,
    },
    {
      provide: EXAM_QUOTA_REPOSITORY,
      useClass: PrismaExamQuotaRepository,
    },
    {
      provide: EXAM_ATTEMPT_REPOSITORY,
      useClass: PrismaExamAttemptRepository,
    },
    ListQuestionBankUseCase,
    ListTopicsUseCase,
    CreateQuestionUseCase,
    GetQuestionUseCase,
    UpdateQuestionUseCase,
    DeleteQuestionUseCase,
    CreateExamUseCase,
    GenerateExamUseCase,
    ListExamsUseCase,
    GetExamUseCase,
    UpdateExamUseCase,
    DeleteExamUseCase,
    ConsumeExamQuotaUseCase,
    ExportExamPdfUseCase,
    StartExamAttemptUseCase,
    SaveAttemptAnswersUseCase,
    SubmitExamAttemptUseCase,
    GetExamAttemptUseCase,
    GetExamResultUseCase,
    ListExamAttemptsUseCase,
    GetExamAnalysisUseCase,
    GetStudentExamAnalyticsUseCase,
    GetExamSignalsUseCase,
    ExamFacade,
  ],
  exports: [ExamFacade],
})
export class ExamModule {}
