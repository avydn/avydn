import { Inject, Injectable } from '@nestjs/common';
import {
  OBJECT_STORAGE,
  type ObjectStorage,
} from '../infrastructure/object-storage';

@Injectable()
export class MediaFacade {
  constructor(
    @Inject(OBJECT_STORAGE)
    private readonly storage: ObjectStorage,
  ) {}

  putObject(input: {
    key: string;
    body: Uint8Array;
    mime: string;
  }): Promise<void> {
    return this.storage.putObject(input);
  }

  getObject(key: string): Promise<Uint8Array> {
    return this.storage.getObject(key);
  }

  getSignedGetUrl(key: string, expiresInSeconds?: number): Promise<string> {
    return this.storage.getSignedGetUrl(key, expiresInSeconds);
  }

  deleteObject(key: string): Promise<void> {
    return this.storage.deleteObject(key);
  }
}
