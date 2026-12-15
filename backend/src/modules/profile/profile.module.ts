import { Module } from '@nestjs/common';
import { AuthGuard } from '../../common/auth';
import { GetMyChildrenUseCase } from './application/get-my-children.use-case';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from './application/get-study-target.use-case';
import { GetUserContactUseCase } from './application/get-user-contact.use-case';
import { GetUserRoleUseCase } from './application/get-user-role.use-case';
import { ListCohortStudentIdsUseCase } from './application/list-cohort-student-ids.use-case';
import { ProfileFacade } from './application/profile.facade';
import { RequireLinkedChildUseCase } from './application/require-linked-child.use-case';
import { UpdateMyProfileUseCase } from './application/update-my-profile.use-case';
import { UpdateStudyTargetUseCase } from './application/update-study-target.use-case';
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
    ProfileFacade,
  ],
  exports: [ProfileFacade, GetUserContactUseCase],
})
export class ProfileModule {}
