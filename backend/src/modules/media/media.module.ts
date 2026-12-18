import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaFacade } from './application/media.facade';
import { MinioObjectStorage } from './infrastructure/minio.object-storage';
import { OBJECT_STORAGE } from './infrastructure/object-storage';
import { InMemoryObjectStorage } from './testing/in-memory-object-storage';

@Module({
  providers: [
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
        if (nodeEnv === 'test') {
          return new InMemoryObjectStorage();
        }

        const accessKey =
          config.get<string>('app.minio.accessKey') ?? 'novisminio';
        const secretKey = config.get<string>('app.minio.secretKey') ?? '';
        return new MinioObjectStorage({
          endpoint: config.get<string>('app.minio.endpoint') ?? 'localhost',
          port: config.get<number>('app.minio.port') ?? 9000,
          bucket: config.get<string>('app.minio.bucket') ?? 'novis',
          accessKey,
          secretKey,
          useSsl: config.get<boolean>('app.minio.useSsl') ?? false,
          publicEndpoint:
            config.get<string>('app.minio.publicEndpoint') ?? 'localhost',
          publicPort: config.get<number>('app.minio.publicPort') ?? 9000,
          publicUseSsl: config.get<boolean>('app.minio.publicUseSsl') ?? false,
          signedUrlTtlSeconds:
            config.get<number>('app.minio.signedUrlTtlSeconds') ?? 900,
          connectTimeoutMs: config.get<number>('app.minio.connectTimeoutMs'),
          requestTimeoutMs: config.get<number>('app.minio.requestTimeoutMs'),
        });
      },
    },
    MediaFacade,
  ],
  exports: [MediaFacade],
})
export class MediaModule {}
