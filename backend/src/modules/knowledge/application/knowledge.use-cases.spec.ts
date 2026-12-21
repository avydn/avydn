import type { ConfigService } from '@nestjs/config';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { IngestKnowledgeDocumentUseCase } from './ingest-document.use-case';
import { SearchKnowledgeUseCase } from './search-knowledge.use-case';
import { FakeEmbeddingProvider } from '../testing/fake-embedding.provider';
import { InMemoryKnowledgeRepository } from '../testing/in-memory-knowledge.repository';
import { hashText } from './manage-knowledge.use-cases';

function uniqueError(target: string | string[]) {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target },
  });
}

function configStub(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    'app.rag.enabled': true,
    'app.rag.topK': 5,
    'app.rag.minScore': 0.5,
    'app.rag.embeddingDimensions': 64,
    'app.rag.embeddingBaseUrl': 'https://example.test/v1',
    'app.rag.embeddingModel': 'fake',
    'app.llm.timeoutMs': 1000,
    ...overrides,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

function setup(overrides: Record<string, unknown> = {}) {
  const repository = new InMemoryKnowledgeRepository();
  const embeddings = new FakeEmbeddingProvider(64);
  const ingest = new IngestKnowledgeDocumentUseCase(
    repository,
    embeddings,
    configStub(overrides),
  );
  const search = new SearchKnowledgeUseCase(
    repository,
    embeddings,
    configStub(overrides),
  );
  return { repository, embeddings, ingest, search };
}

const content = `فصل اول: مشتق\n${'مشتق تابع یعنی نرخ تغییرات آن. '.repeat(30)}`;

describe('knowledge ingestion and retrieval', () => {
  it('is idempotent by content hash', async () => {
    const { ingest, repository } = setup();
    const input = {
      id: 'doc-1',
      title: 'ریاضی',
      subject: 'math',
      contentHash: hashText(content),
      content,
    };
    const first = await ingest.start(input);
    const second = await ingest.start({ ...input, id: 'doc-2' });
    expect(first.id).toBe(second.id);
    expect(await repository.findById('doc-2')).toBeNull();
  });

  it('reuses the winning row when a concurrent insert hits the unique hash', async () => {
    const { ingest, repository } = setup();
    const input = {
      id: 'doc-loser',
      title: 'ریاضی',
      subject: 'math',
      contentHash: hashText(content),
      content,
    };
    const winner = await repository.createDocument({
      ...input,
      id: 'doc-winner',
    });
    // Simulate the race (#239): the pre-check misses, then the insert loses to
    // the concurrent upload that committed first.
    jest.spyOn(repository, 'findByHash').mockResolvedValueOnce(null);
    jest
      .spyOn(repository, 'createDocument')
      .mockRejectedValueOnce(uniqueError(['content_hash']));

    const result = await ingest.start(input);

    expect(result.id).toBe(winner.id);
    expect(await repository.findById('doc-loser')).toBeNull();
  });

  it('maps a lost race with no usable row to CONFLICT instead of 500', async () => {
    const { ingest, repository } = setup();
    jest.spyOn(repository, 'findByHash').mockResolvedValue(null);
    jest
      .spyOn(repository, 'createDocument')
      .mockRejectedValueOnce(uniqueError(['content_hash']));

    await expect(
      ingest.start({
        id: 'doc-loser',
        title: 'ریاضی',
        subject: 'math',
        contentHash: hashText(content),
        content,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('re-ingests a failed document under a fresh id', async () => {
    const { ingest, repository } = setup();
    const input = {
      id: 'doc-1',
      title: 'ریاضی',
      subject: 'math',
      contentHash: hashText(content),
      content,
    };
    const first = await ingest.start(input);
    await repository.updateStatus(first.id, 'failed');

    const second = await ingest.start({ ...input, id: 'doc-2' });

    expect(second.id).toBe('doc-2');
    expect(await repository.findById('doc-1')).toBeNull();
  });

  it('does not start a second processing pass while one owns the document', async () => {
    const { ingest, repository, embeddings } = setup();
    const input = {
      id: 'doc-1',
      title: 'ریاضی',
      subject: 'math',
      contentHash: hashText(content),
      content,
    };
    const document = await repository.createDocument(input);
    await repository.updateStatus(document.id, 'processing');
    const embed = jest.spyOn(embeddings, 'embed');

    const current = await ingest.process(document.id, input);

    expect(current.status).toBe('processing');
    expect(embed).not.toHaveBeenCalled();
  });

  it('ingests, embeds and finds a document', async () => {
    const { ingest, search, repository } = setup();
    const document = await ingest.execute({
      id: 'doc-1',
      title: 'مبانی مشتق',
      subject: 'math',
      grade: 10,
      contentHash: hashText(content),
      content,
    });
    expect(document.status).toBe('ready');
    expect(document.chunkCount).toBeGreaterThan(0);
    const [stored] = await repository.listChunks('doc-1');
    const result = await search.execute({
      query: stored?.content ?? 'مشتق',
      subject: 'math',
    });
    expect(result.disabled).toBe(false);
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.context).toContain('<منبع');
    expect(result.citations[0]?.title).toBe('مبانی مشتق');
  });

  it('filters by subject and grade and caps topK', async () => {
    const { ingest, search } = setup();
    await ingest.execute({
      id: 'doc-1',
      title: 'مبانی مشتق',
      subject: 'math',
      grade: 10,
      contentHash: hashText(content),
      content,
    });
    expect(
      (await search.execute({ query: 'مشتق', subject: 'physics' })).chunks,
    ).toEqual([]);
    expect((await search.execute({ query: 'مشتق', grade: 11 })).chunks).toEqual(
      [],
    );
    const capped = await search.execute({ query: 'مشتق', topK: 100 });
    expect(capped.chunks.length).toBeLessThanOrEqual(10);
  });

  it('disables retrieval when the flag is off', async () => {
    const { ingest } = setup();
    await ingest.execute({
      id: 'doc-1',
      title: 'مبانی مشتق',
      subject: 'math',
      contentHash: hashText(content),
      content,
    });
    const disabled = setup({ 'app.rag.enabled': false });
    const result = await disabled.search.execute({ query: 'مشتق' });
    expect(result.disabled).toBe(true);
    expect(result.citations).toEqual([]);
  });

  it('marks a failed ingestion and removes partial chunks', async () => {
    const repository = new InMemoryKnowledgeRepository();
    const embeddings = new FakeEmbeddingProvider(64);
    jest
      .spyOn(embeddings, 'embed')
      .mockRejectedValue(new Error('provider down'));
    const ingest = new IngestKnowledgeDocumentUseCase(
      repository,
      embeddings,
      configStub(),
    );
    const document = await ingest.start({
      id: 'doc-1',
      title: 'سند',
      subject: 'math',
      contentHash: hashText(content),
      content,
    });
    await expect(
      ingest.process(document.id, { content } as never),
    ).rejects.toThrow();
    const failed = await repository.findById(document.id);
    expect(failed?.status).toBe('failed');
    expect(await repository.listChunks(document.id)).toEqual([]);
  });

  it('reindexes stored chunks without the original file', async () => {
    const { ingest, repository } = setup();
    await ingest.execute({
      id: 'doc-1',
      title: 'سند',
      subject: 'math',
      contentHash: hashText(content),
      content,
    });
    const before = await repository.listChunks('doc-1');
    const reindexed = await ingest.reindex('doc-1');
    expect(reindexed.status).toBe('ready');
    expect(await repository.listChunks('doc-1')).toHaveLength(before.length);
  });

  it('uses deterministic fake embeddings', async () => {
    const provider = new FakeEmbeddingProvider(8);
    const [first] = await provider.embed(['متن یکسان']);
    const [second] = await provider.embed(['متن یکسان']);
    const [other] = await provider.embed(['متن متفاوت']);
    expect(first).toEqual(second);
    expect(first).toHaveLength(8);
    expect(first).not.toEqual(other);
  });
});
