import { Inject, Injectable } from '@nestjs/common';
import { ProfileDomainError } from '../domain/profile.errors';
import type { StudentSnapshotRecord } from '../infrastructure/persistence/profile.repository';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class GetStudentSnapshotUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(studentId: string): Promise<StudentSnapshotRecord> {
    const snapshot = await this.profiles.findStudentSnapshot(studentId);
    if (!snapshot) {
      throw new ProfileDomainError('NOT_FOUND', 'دانش‌آموز پیدا نشد.');
    }
    return snapshot;
  }
}
