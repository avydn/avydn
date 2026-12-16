import multipart from '@fastify/multipart';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { MAX_KNOWLEDGE_FILE_BYTES } from '../../modules/knowledge/domain/file-rules';

export async function registerMultipart(
  app: NestFastifyApplication,
): Promise<void> {
  await app.register(multipart, {
    limits: {
      // #27: the global cap is the largest limit any route allows (the
      // 20MB knowledge upload). Tighter per-route caps stay in the domain
      // layer — e.g. the 5MB homework image in `assertHomeworkImage`.
      fileSize: MAX_KNOWLEDGE_FILE_BYTES,
      files: 1,
      fields: 8,
    },
    // Controllers must turn an oversized file into their own VALIDATION
    // domain error, so the plugin must not throw its 413 from `toBuffer()`.
    // Each upload controller checks `part.file.truncated` instead (#27).
    throwFileSizeLimit: false,
    attachFieldsToBody: false,
  });
}
