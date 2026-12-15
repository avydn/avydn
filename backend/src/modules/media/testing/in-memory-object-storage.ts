/* eslint-disable @typescript-eslint/require-await */
import { MediaDomainError } from '../domain/media.errors';
import type {
  ObjectStorage,
  PutObjectInput,
} from '../infrastructure/object-storage';

export class InMemoryObjectStorage implements ObjectStorage {
  readonly objects = new Map<string, { body: Uint8Array; mime: string }>();

  async putObject(input: PutObjectInput): Promise<void> {
    this.objects.set(input.key, {
      body: Uint8Array.from(input.body),
      mime: input.mime,
    });
  }

  async getObject(key: string): Promise<Uint8Array> {
    const row = this.objects.get(key);
    if (!row) {
      throw new MediaDomainError('NOT_FOUND', 'فایل پیدا نشد.');
    }
    return Uint8Array.from(row.body);
  }

  async getSignedGetUrl(key: string): Promise<string> {
    if (!this.objects.has(key)) {
      throw new MediaDomainError('NOT_FOUND', 'فایل پیدا نشد.');
    }
    return `memory://${key}`;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}
