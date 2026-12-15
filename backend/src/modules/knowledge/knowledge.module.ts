import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../../common/auth';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeFacade } from './application/knowledge.facade';
import { IngestKnowledgeDocumentUseCase } from './application/ingest-document.use-case';
import {
  DeleteKnowledgeDocumentUseCase,
  GetKnowledgeDocumentUseCase,
  ListKnowledgeUseCase,
  ReindexKnowledgeDocumentUseCase,
} from './application/manage-knowledge.use-cases';
import { SearchKnowledgeUseCase } from './application/search-knowledge.use-case';
import { EMBEDDING_PROVIDER } from './infrastructure/embedding/embedding.provider';
import { OpenAiCompatibleEmbeddingProvider } from './infrastructure/embedding/openai-compatible.embedding';
import { KNOWLEDGE_REPOSITORY } from './infrastructure/persistence/knowledge.repository';
import { PrismaKnowledgeRepository } from './infrastructure/persistence/prisma-knowledge.repository';
import { FakeEmbeddingProvider } from './testing/fake-embedding.provider';

@Module({
  controllers: [KnowledgeController],
  providers: [
    AuthGuard,
    {
      provide: KNOWLEDGE_REPOSITORY,
      useClass: PrismaKnowledgeRepository,
    },
    {
      provide: EMBEDDING_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (config.get<string>('app.nodeEnv') === 'test') {
          // The HNSW column is vector(1536) in the migration; tests must match
          // the schema even when a local Ollama embedding model is configured.
          return new FakeEmbeddingProvider(1536);
        }
        return new OpenAiCompatibleEmbeddingProvider(config);
      },
    },
    IngestKnowledgeDocumentUseCase,
    SearchKnowledgeUseCase,
    ListKnowledgeUseCase,
    GetKnowledgeDocumentUseCase,
    DeleteKnowledgeDocumentUseCase,
    ReindexKnowledgeDocumentUseCase,
    KnowledgeFacade,
  ],
  exports: [KnowledgeFacade],
})
export class KnowledgeModule {}
