import { Inject, Injectable } from '@nestjs/common';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class ListCohortStudentIdsUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  execute(
    grade: number,
    track: string | null,
    excludeStudentId: string,
  ): Promise<string[]> {
    return this.profiles.listCohortStudentIds(grade, track, excludeStudentId);
  }
}
