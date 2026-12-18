import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { S3Client } from '@aws-sdk/client-s3';
import { MediaDomainError } from '../domain/media.errors';
import {
  MinioObjectStorage,
  type MinioStorageConfig,
} from './minio.object-storage';

// Staging shape: public media is served through the https gateway on 443.
const stagingConfig: MinioStorageConfig = {
  endpoint: 'storage',
  port: 9000,
  bucket: 'novis',
  accessKey: 'test-access-key',
  secretKey: 'test-secret-key',
  useSsl: false,
  publicEndpoint: 'novis.avyd.ir',
  publicPort: 443,
  publicUseSsl: true,
  signedUrlTtlSeconds: 900,
};

type StorageInternals = { internal: S3Client; signer: S3Client };

function clientOf(
  storage: MinioObjectStorage,
  which: 'internal' | 'signer',
): S3Client {
  return (storage as unknown as StorageInternals)[which];
}

async function handlerConfigOf(
  client: S3Client,
): Promise<Record<string, unknown>> {
  const handler = client.config.requestHandler as unknown as {
    configProvider: Promise<Record<string, unknown>>;
  };
  return handler.configProvider;
}

describe('MinioObjectStorage public signed URL origin', () => {
  it('signs https URLs without :443 when publicUseSsl is true', async () => {
    const storage = new MinioObjectStorage({
      ...stagingConfig,
      publicUseSsl: true,
    });

    const url = await storage.getSignedGetUrl('homework/u1/c1/a1.jpg');

    expect(url.startsWith('https://novis.avyd.ir/novis/')).toBe(true);
    expect(url).not.toContain(':443');
  });

  it('keeps the http scheme and port when publicUseSsl is false', async () => {
    const storage = new MinioObjectStorage({
      ...stagingConfig,
      publicUseSsl: false,
    });

    const url = await storage.getSignedGetUrl('homework/u1/c1/a1.jpg');

    // The mixed-content bug from #119: https app, http media URL.
    expect(url.startsWith('http://novis.avyd.ir:443/novis/')).toBe(true);
  });

  it('omits :80 for plain http on the default port', async () => {
    const storage = new MinioObjectStorage({
      ...stagingConfig,
      publicPort: 80,
      publicUseSsl: false,
    });

    const url = await storage.getSignedGetUrl('homework/u1/c1/a1.jpg');

    expect(url.startsWith('http://novis.avyd.ir/novis/')).toBe(true);
    expect(url).not.toContain(':80');
  });
});

describe('MinioObjectStorage network timeouts (#123)', () => {
  it('bounds connection and request time on both S3 clients by default', async () => {
    // AWS SDK defaults both to 0 (no cap): a suspended endpoint keeps the
    // upload request open indefinitely.
    const storage = new MinioObjectStorage(stagingConfig);

    for (const which of ['internal', 'signer'] as const) {
      const config = await handlerConfigOf(clientOf(storage, which));
      expect(config).toMatchObject({
        connectionTimeout: 2_000,
        requestTimeout: 30_000,
        throwOnRequestTimeout: true,
      });
    }
  });

  it('lets env-driven values override the defaults', async () => {
    const storage = new MinioObjectStorage({
      ...stagingConfig,
      connectTimeoutMs: 1_500,
      requestTimeoutMs: 7_000,
    });

    const config = await handlerConfigOf(clientOf(storage, 'internal'));
    expect(config).toMatchObject({
      connectionTimeout: 1_500,
      requestTimeout: 7_000,
    });
  });

  describe('against a suspended storage endpoint', () => {
    let server: Server;
    let port: number;

    beforeEach(async () => {
      // Accepts the connection and never answers, like a hung S3 endpoint.
      server = createServer(() => undefined);
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
      port = (server.address() as AddressInfo).port;
    });

    afterEach(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    it('fails putObject fast with STORAGE_UNAVAILABLE instead of hanging', async () => {
      const storage = new MinioObjectStorage({
        ...stagingConfig,
        endpoint: '127.0.0.1',
        port,
        connectTimeoutMs: 1_000,
        requestTimeoutMs: 200,
      });

      const startedAt = Date.now();
      const attempt = storage.putObject({
        key: 'homework/u1/c1/a1.jpg',
        body: new Uint8Array([1, 2, 3]),
        mime: 'image/jpeg',
      });

      await expect(attempt).rejects.toMatchObject({
        code: 'STORAGE_UNAVAILABLE',
      });
      expect(Date.now() - startedAt).toBeLessThan(5_000);
    });

    it('maps a timed-out getObject to NOT_FOUND', async () => {
      const storage = new MinioObjectStorage({
        ...stagingConfig,
        endpoint: '127.0.0.1',
        port,
        connectTimeoutMs: 1_000,
        requestTimeoutMs: 200,
      });

      await expect(
        storage.getObject('homework/u1/c1/a1.jpg'),
      ).rejects.toBeInstanceOf(MediaDomainError);
    });
  });
});
