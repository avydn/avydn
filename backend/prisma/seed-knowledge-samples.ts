/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Seeds a few short, original sample texts for non-production knowledge demos.
 * Uses deterministic fake embeddings so no API key is required.
 * Run: npm run prisma:seed:knowledge
 */
import { randomUUID } from 'crypto';
import { config as loadEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma-client/client';
import { IngestKnowledgeDocumentUseCase } from '../src/modules/knowledge/application/ingest-document.use-case';
import { hashText } from '../src/modules/knowledge/application/manage-knowledge.use-cases';
import { PrismaKnowledgeRepository } from '../src/modules/knowledge/infrastructure/persistence/prisma-knowledge.repository';
import { FakeEmbeddingProvider } from '../src/modules/knowledge/testing/fake-embedding.provider';

const SAMPLES = [
  {
    title: 'نمونه: مفهوم مشتق',
    subject: 'math',
    grade: 10,
    content:
      'مشتق یک تابع در نقطهای، نرخ تغییرات لحظهای آن تابع است. ' +
      'اگر فاصله بر حسب زمان باشد، مشتق فاصله نسبت به زمان همان سرعت لحظهای است. ' +
      'برای یافتن مشتق میتوانیم از قواعد ساده آغاز کنیم: مشتق x برابر یک و مشتق x به توان n برابر n ضرب x به توان n منهای یک است.',
  },
  {
    title: 'نمونه: فتوسنتز',
    subject: 'science',
    grade: 9,
    content:
      'فتوسنتز فرآیندی است که گیاهان با استفاده از نور خورشید، آب و دیاکسید کربن، ماده غذایی خود را میسازند. ' +
      'این فرآیند در یاختههای سبز و در اندامککلروپلاست رخ میدهد و اکسیژن آزاد میکند. ' +
      'دو مرحله اصلی آن، واکنشهای نوری و چرخه کالوین است.',
  },
  {
    title: 'نمونه: جمله و فعل',
    subject: 'persian',
    grade: 7,
    content:
      'جمله از بههم پیوستن کلمات ساخته میشود و معنای کاملی میرساند. ' +
      'هر جمله دست کم یک فعل دارد. فعل کلمهای است که انجام یک عمل یا حالت را بیان میکند. ' +
      'نهاد و گزاره دو بخش اصلی جملهاند.',
  },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Knowledge sample seeding is disabled in production.');
  }
  loadEnv();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const repository = new PrismaKnowledgeRepository(prisma);
  const embeddings = new FakeEmbeddingProvider(1536);
  const config = {
    get: (key: string) =>
      key === 'app.rag.embeddingDimensions' ? 1536 : undefined,
  };
  const ingest = new IngestKnowledgeDocumentUseCase(
    repository,
    embeddings,
    config as never,
  );

  for (const sample of SAMPLES) {
    const input = {
      id: randomUUID(),
      title: sample.title,
      subject: sample.subject,
      grade: sample.grade,
      sourceType: 'note' as const,
      contentHash: hashText(sample.content),
      content: sample.content,
      mime: 'text/plain' as const,
    };
    const document = await ingest.execute(input);
    console.log(`seeded ${document.title} (${document.status}, ${document.chunkCount} chunks)`);
  }
  await prisma.$disconnect();
}

main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
