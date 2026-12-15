import { Inject, Injectable } from '@nestjs/common';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class GetStudyTargetUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  execute(studentId: string): Promise<number | null> {
    return this.profiles.findStudyTarget(studentId);
  }
}
