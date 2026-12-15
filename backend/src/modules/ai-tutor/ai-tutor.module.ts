import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RedisOptions } from 'ioredis';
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
import { ProcessOcrJobUseCase } from './application/process-ocr-job.use-case';
import { SendMessageUseCase } from './application/send-message.use-case';
import { UploadAttachmentUseCase } from './application/upload-attachment.use-case';
import {
  GetConversationMessagesUseCase,
  UpdateConversationUseCase,
} from './application/update-conversation.use-case';
import { LLM_PROVIDER } from './infrastructure/llm/llm.provider';
import { OpenAiCompatibleLlmProvider } from './infrastructure/llm/openai-compatible.llm.provider';
import { BullMqOcrQueuePort } from './infrastructure/ocr/bullmq-ocr-queue';
import { OCR_QUEUE_NAME, OCR_QUEUE_PORT } from './infrastructure/ocr/ocr-queue';
import { createOcrProvider } from './infrastructure/ocr/ocr-provider.factory';
import { OCR_PROVIDER } from './infrastructure/ocr/ocr.provider';
import { OcrProcessor } from './infrastructure/ocr/ocr.processor';
import { CONVERSATION_REPOSITORY } from './infrastructure/persistence/conversation.repository';
import { PrismaConversationRepository } from './infrastructure/persistence/prisma-conversation.repository';
import { FakeLlmProvider } from './testing/fake-llm.provider';
import { FakeOcrQueuePort } from './testing/fake-ocr-queue';
import { AiTutorController } from './ai-tutor.controller';

// Async OCR (#7): BullMQ/Redis outside test; in NODE_ENV=test an in-memory
// fake queue drives the same ProcessOcrJobUseCase so unit tests need no Redis.
const IS_TEST_ENV = process.env.NODE_ENV === 'test';

function redisConnection(config: ConfigService): RedisOptions {
  const url = config.get<string>('app.redis.url') ?? '';
  try {
    const parsed = new URL(url);
    if (parsed.hostname) {
      const connection: RedisOptions = {
        host: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : 6379,
        // BullMQ requirement (blocking worker commands must not be
        // capped by ioredis' per-request retry limit).
        maxRetriesPerRequest: null,
      };
      if (parsed.password) connection.password = parsed.password;
      if (parsed.username) connection.username = parsed.username;
      const db = parsed.pathname.replace('/', '');
      if (db) connection.db = Number(db);
      return connection;
    }
  } catch {
    // Fall through to host/port config.
  }
  return {
    host: config.get<string>('app.redis.host') ?? 'localhost',
    port: config.get<number>('app.redis.port') ?? 6379,
    maxRetriesPerRequest: null,
  };
}

@Module({
  imports: [
    ProfileModule,
    BillingModule,
    MediaModule,
    KnowledgeModule,
    WorkspaceModule,
    ExamModule,
    forwardRef(() => AnalyticsModule),
    ...(IS_TEST_ENV
      ? []
      : [
          BullModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
              connection: redisConnection(config),
            }),
          }),
          BullModule.registerQueue({ name: OCR_QUEUE_NAME }),
        ]),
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
      useFactory: (config: ConfigService) => createOcrProvider(config),
    },
    ProcessOcrJobUseCase,
    ...(IS_TEST_ENV
      ? [
          {
            provide: OCR_QUEUE_PORT,
            inject: [ProcessOcrJobUseCase],
            useFactory: (processOcrJob: ProcessOcrJobUseCase) => {
              const queue = new FakeOcrQueuePort();
              queue.setHandler((data, attempt) =>
                processOcrJob.execute(data, attempt),
              );
              queue.autoProcess = true;
              return queue;
            },
          },
        ]
      : [
          { provide: OCR_QUEUE_PORT, useClass: BullMqOcrQueuePort },
          OcrProcessor,
        ]),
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
