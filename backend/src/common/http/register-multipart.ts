import multipart from '@fastify/multipart';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { MAX_HOMEWORK_IMAGE_BYTES } from '../../modules/media/domain/file-rules';

export async function registerMultipart(
  app: NestFastifyApplication,
): Promise<void> {
  await app.register(multipart, {
    limits: {
      fileSize: MAX_HOMEWORK_IMAGE_BYTES,
      files: 1,
      fields: 8,
    },
    attachFieldsToBody: false,
  });
}
