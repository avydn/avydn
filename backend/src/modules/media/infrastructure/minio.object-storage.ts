import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger } from '@nestjs/common';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { MediaDomainError } from '../domain/media.errors';
import type { ObjectStorage, PutObjectInput } from './object-storage';

export type MinioStorageConfig = {
  endpoint: string;
  port: number;
  bucket: string;
  accessKey: string;
  secretKey: string;
  useSsl: boolean;
  publicEndpoint: string;
  publicPort: number;
  publicUseSsl: boolean;
  signedUrlTtlSeconds: number;
  connectTimeoutMs?: number;
  requestTimeoutMs?: number;
};

// Bounded S3 waits (#123). The AWS SDK defaults both to 0 (no cap), so a
// suspended storage endpoint can pin an upload request indefinitely.
export const DEFAULT_STORAGE_CONNECTION_TIMEOUT_MS = 2_000;
export const DEFAULT_STORAGE_REQUEST_TIMEOUT_MS = 30_000;

function createRequestHandler(config: MinioStorageConfig): NodeHttpHandler {
  return new NodeHttpHandler({
    connectionTimeout:
      config.connectTimeoutMs ?? DEFAULT_STORAGE_CONNECTION_TIMEOUT_MS,
    requestTimeout:
      config.requestTimeoutMs ?? DEFAULT_STORAGE_REQUEST_TIMEOUT_MS,
    // Without this the SDK only warns when the request deadline passes.
    throwOnRequestTimeout: true,
  });
}

function origin(endpoint: string, port: number, useSsl: boolean): string {
  const protocol = useSsl ? 'https' : 'http';
  const host = endpoint.includes(':') ? `[${endpoint}]` : endpoint;
  const omitPort = (!useSsl && port === 80) || (useSsl && port === 443);
  return omitPort ? `${protocol}://${host}` : `${protocol}://${host}:${port}`;
}

export class MinioObjectStorage implements ObjectStorage {
  private readonly logger = new Logger(MinioObjectStorage.name);
  private readonly internal: S3Client;
  private readonly signer: S3Client;

  constructor(private readonly config: MinioStorageConfig) {
    const credentials = {
      accessKeyId: config.accessKey,
      secretAccessKey: config.secretKey,
    };
    this.internal = new S3Client({
      region: 'us-east-1',
      endpoint: origin(config.endpoint, config.port, config.useSsl),
      forcePathStyle: true,
      credentials,
      requestHandler: createRequestHandler(config),
    });
    this.signer = new S3Client({
      region: 'us-east-1',
      endpoint: origin(
        config.publicEndpoint,
        config.publicPort,
        config.publicUseSsl,
      ),
      forcePathStyle: true,
      credentials,
      requestHandler: createRequestHandler(config),
    });
  }

  async putObject(input: PutObjectInput): Promise<void> {
    try {
      await this.internal.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: input.key,
          Body: Buffer.from(input.body),
          ContentType: input.mime,
        }),
      );
    } catch (error) {
      this.logger.warn(error, `MinIO putObject failed for ${input.key}`);
      throw new MediaDomainError(
        'STORAGE_UNAVAILABLE',
        'ذخیره عکس ناموفق بود. لطفاً دوباره تلاش کنید.',
      );
    }
  }

  async getObject(key: string): Promise<Uint8Array> {
    try {
      const response = await this.internal.send(
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
        }),
      );
      const bytes = await response.Body?.transformToByteArray();
      if (!bytes) {
        throw new MediaDomainError('NOT_FOUND', 'فایل پیدا نشد.');
      }
      return bytes;
    } catch (error) {
      if (error instanceof MediaDomainError) throw error;
      this.logger.warn(error, `MinIO getObject failed for ${key}`);
      throw new MediaDomainError('NOT_FOUND', 'فایل پیدا نشد.');
    }
  }

  async getSignedGetUrl(
    key: string,
    expiresInSeconds = this.config.signedUrlTtlSeconds,
  ): Promise<string> {
    try {
      return await getSignedUrl(
        this.signer,
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
        }),
        { expiresIn: expiresInSeconds },
      );
    } catch (error) {
      this.logger.warn(error, `MinIO signed URL failed for ${key}`);
      throw new MediaDomainError(
        'STORAGE_UNAVAILABLE',
        'آدرس نمایش عکس در دسترس نیست.',
      );
    }
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.internal.send(
        new DeleteObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
        }),
      );
    } catch (error) {
      this.logger.warn(error, `MinIO deleteObject failed for ${key}`);
    }
  }
}
