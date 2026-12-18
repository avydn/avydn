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
