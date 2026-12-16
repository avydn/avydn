import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service';

function makeService(): PrismaService {
  const config = {
    getOrThrow: jest.fn(
      () => 'postgresql://novis:novis@localhost:5432/novis?schema=public',
    ),
  } as unknown as ConfigService;
  return new PrismaService(config);
}

describe('PrismaService shutdown (#25)', () => {
  it('disconnects on application shutdown so in-flight requests drain first', async () => {
    const service = makeService();
    const disconnect = jest.fn(() => Promise.resolve());
    service.$disconnect = disconnect as typeof service.$disconnect;

    await service.onApplicationShutdown();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('does not disconnect on module destroy (that phase precedes HTTP drain)', () => {
    const service = makeService();
    expect(
      (service as { onModuleDestroy?: unknown }).onModuleDestroy,
    ).toBeUndefined();
  });
});
