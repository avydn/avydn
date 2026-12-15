import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../../common/auth';
import { AnalyticsFacade } from '../analytics/application/analytics.facade';
import { AnalyticsModule } from '../analytics/analytics.module';
import { BillingModule } from '../billing/billing.module';
import { ExamFacade } from '../exam/application/exam.facade';
import { ExamModule } from '../exam/exam.module';
import { KnowledgeFacade } from '../knowledge/application/knowledge.facade';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { MediaModule } from '../media/media.module';
import { ProfileModule } from '../profile/profile.module';
import { WorkspaceFacade } from '../workspace/application/workspace.facade';
import { WorkspaceModule } from '../workspace/workspace.module';
import { AgentRunner } from './application/agent/agent-runner';
import { createTutorTools, TUTOR_TOOLS } from './application/agent/tutor-tools';
import { AiTutorFacade } from './application/ai-tutor.facade';
import { CreateConversationUseCase } from './application/create-conversation.use-case';
import { DeleteConversationUseCase } from './application/delete-conversation.use-case';
import { GetConversationUseCase } from './application/get-conversation.use-case';
import { GetDailyUsageUseCase } from './application/get-daily-usage.use-case';
import { GetProgressSignalsUseCase } from './application/get-progress-signals.use-case';
import { ListConversationsUseCase } from './application/list-conversations.use-case';
import { SendMessageUseCase } from './application/send-message.use-case';
import { UploadAttachmentUseCase } from './application/upload-attachment.use-case';
import {
  GetConversationMessagesUseCase,
  UpdateConversationUseCase,
} from './application/update-conversation.use-case';
import { LLM_PROVIDER } from './infrastructure/llm/llm.provider';
import { OpenAiCompatibleLlmProvider } from './infrastructure/llm/openai-compatible.llm.provider';
import { GoogleVisionOcrProvider } from './infrastructure/ocr/google-vision.ocr.provider';
import { OCR_PROVIDER } from './infrastructure/ocr/ocr.provider';
import { TesseractOcrProvider } from './infrastructure/ocr/tesseract.ocr.provider';
import { CONVERSATION_REPOSITORY } from './infrastructure/persistence/conversation.repository';
import { PrismaConversationRepository } from './infrastructure/persistence/prisma-conversation.repository';
import { FakeLlmProvider } from './testing/fake-llm.provider';
import { FakeOcrProvider } from './testing/fake-ocr.provider';
import { AiTutorController } from './ai-tutor.controller';

@Module({
  imports: [
    ProfileModule,
    BillingModule,
    MediaModule,
    KnowledgeModule,
    WorkspaceModule,
    ExamModule,
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [AiTutorController],
  providers: [
    AuthGuard,
    {
      provide: CONVERSATION_REPOSITORY,
      useClass: PrismaConversationRepository,
    },
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('app.nodeEnv') === 'test'
          ? new FakeLlmProvider()
          : new OpenAiCompatibleLlmProvider(config),
    },
    {
      provide: OCR_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
        const provider = config.get<string>('app.ocr.provider') ?? 'tesseract';
        const visionKey = (
          config.get<string>('app.ocr.googleVisionApiKey') ?? ''
        ).trim();
        if (nodeEnv === 'test' || provider === 'fake') {
          return new FakeOcrProvider();
        }
        if (provider === 'google-vision' && visionKey) {
          return new GoogleVisionOcrProvider(visionKey);
        }
        return new TesseractOcrProvider();
      },
    },
    ListConversationsUseCase,
    GetConversationUseCase,
    GetDailyUsageUseCase,
    GetProgressSignalsUseCase,
    CreateConversationUseCase,
    SendMessageUseCase,
    DeleteConversationUseCase,
    UploadAttachmentUseCase,
    UpdateConversationUseCase,
    GetConversationMessagesUseCase,
    AgentRunner,
    {
      provide: TUTOR_TOOLS,
      inject: [KnowledgeFacade, AnalyticsFacade, WorkspaceFacade, ExamFacade],
      useFactory: (
        knowledge: KnowledgeFacade,
        analytics: AnalyticsFacade,
        workspace: WorkspaceFacade,
        exams: ExamFacade,
      ) => createTutorTools({ knowledge, analytics, workspace, exams }),
    },
    AiTutorFacade,
  ],
  exports: [AiTutorFacade, AgentRunner, TUTOR_TOOLS],
})
export class AiTutorModule {}
