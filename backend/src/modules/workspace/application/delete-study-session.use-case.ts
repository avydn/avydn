import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  STUDY_SESSION_REPOSITORY,
  type StudySessionRepository,
} from '../infrastructure/persistence/study-session.repository';
import { assertOwnedSession } from './study-access';

@Injectable()
export class DeleteStudySessionUseCase {
  constructor(
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly sessions: StudySessionRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<void> {
    assertOwnedSession(authUser, await this.sessions.findById(id));
    await this.sessions.delete(id);
  }
}
