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

  /**
   * Batch form (#28): one repository query, keyed by student id.
   * Unknown/non-student ids are omitted (callers apply their fallback).
   */
  async executeMany(
    studentIds: string[],
  ): Promise<Map<string, StudentSnapshotRecord>> {
    const uniqueIds = [...new Set(studentIds)];
    if (uniqueIds.length === 0) return new Map();
    const snapshots = await this.profiles.findStudentSnapshots(uniqueIds);
    return new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  }
}
