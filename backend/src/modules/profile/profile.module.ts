import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AuthGuard } from '../../common/auth';
import { ApproveParentLinkUseCase } from './application/approve-parent-link.use-case';
import { GetMyChildrenUseCase } from './application/get-my-children.use-case';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from './application/get-study-target.use-case';
import { GetUserContactUseCase } from './application/get-user-contact.use-case';
import { GetUserRoleUseCase } from './application/get-user-role.use-case';
import { ListCohortStudentIdsUseCase } from './application/list-cohort-student-ids.use-case';
import { ListPendingParentLinksUseCase } from './application/list-pending-parent-links.use-case';
import { ProfileFacade } from './application/profile.facade';
import { RequireLinkedChildUseCase } from './application/require-linked-child.use-case';
import { UpdateMyProfileUseCase } from './application/update-my-profile.use-case';
import { UpdateStudyTargetUseCase } from './application/update-study-target.use-case';
import { InMemoryInviteAttemptStore } from './infrastructure/invite-attempts/in-memory-invite-attempt-store';
import { INVITE_ATTEMPT_STORE } from './infrastructure/invite-attempts/invite-attempt-store';
import { RedisInviteAttemptStore } from './infrastructure/invite-attempts/redis-invite-attempt-store';
import { PROFILE_REPOSITORY } from './infrastructure/persistence/profile.repository';
import { PrismaProfileRepository } from './infrastructure/persistence/prisma-profile.repository';
import { ProfileController } from './profile.controller';

@Module({
  controllers: [ProfileController],
  providers: [
    AuthGuard,
    {
      provide: PROFILE_REPOSITORY,
      useClass: PrismaProfileRepository,
    },
    {
      // #23: Redis-backed in production (same REDIS_* config as BullMQ);
      // in-memory under NODE_ENV=test, mirroring the OCR fake queue (#7).
      provide: INVITE_ATTEMPT_STORE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (config.get<string>('app.nodeEnv') === 'test') {
          return new InMemoryInviteAttemptStore();
        }
        const url =
          config.get<string>('app.redis.url') ?? 'redis://localhost:6379';
        const client = new Redis(url, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2_000,
          retryStrategy: (times) => Math.min(times * 200, 2_000),
        });
        client.on('error', () => undefined);
        return new RedisInviteAttemptStore(client);
      },
    },
    GetMyProfileUseCase,
    UpdateMyProfileUseCase,
    GetMyChildrenUseCase,
    GetStudentSnapshotUseCase,
    ListCohortStudentIdsUseCase,
    RequireLinkedChildUseCase,
    GetUserContactUseCase,
    GetUserRoleUseCase,
    GetStudyTargetUseCase,
    UpdateStudyTargetUseCase,
    ApproveParentLinkUseCase,
    ListPendingParentLinksUseCase,
    ProfileFacade,
  ],
  exports: [ProfileFacade, GetUserContactUseCase],
})
export class ProfileModule {}
