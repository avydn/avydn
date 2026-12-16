import { Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import type {
  ChildSummary,
  PendingParentLink,
  UpdateProfileCommand,
  UserProfileView,
} from '../domain/profile.types';
import { ApproveParentLinkUseCase } from './approve-parent-link.use-case';
import { ListPendingParentLinksUseCase } from './list-pending-parent-links.use-case';
import type { StudentSnapshotRecord } from '../infrastructure/persistence/profile.repository';
import { GetMyChildrenUseCase } from './get-my-children.use-case';
import { GetMyProfileUseCase } from './get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './get-student-snapshot.use-case';
import { GetUserContactUseCase } from './get-user-contact.use-case';
import { GetUserRoleUseCase } from './get-user-role.use-case';
import { GetStudyTargetUseCase } from './get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from './list-cohort-student-ids.use-case';
import { RequireLinkedChildUseCase } from './require-linked-child.use-case';
import { UpdateMyProfileUseCase } from './update-my-profile.use-case';
import { UpdateStudyTargetUseCase } from './update-study-target.use-case';

/**
 * Public facade for other modules (Identity, Analytics, etc.).
 * Cross-module callers must use this — never Profile repositories.
 */
@Injectable()
export class ProfileFacade {
  constructor(
    private readonly getMyProfile: GetMyProfileUseCase,
    private readonly updateMyProfile: UpdateMyProfileUseCase,
    private readonly getMyChildren: GetMyChildrenUseCase,
    private readonly getStudentSnapshot: GetStudentSnapshotUseCase,
    private readonly listCohortIds: ListCohortStudentIdsUseCase,
    private readonly requireLinkedChildUseCase: RequireLinkedChildUseCase,
    private readonly getStudyTargetUseCase: GetStudyTargetUseCase,
    private readonly updateStudyTargetUseCase: UpdateStudyTargetUseCase,
    @Optional() private readonly getUserContact?: GetUserContactUseCase,
    @Optional() private readonly getUserRole?: GetUserRoleUseCase,
    // Appended optional (#23) like the contact/role pair above so existing
    // hand-built facades in other modules' tests keep compiling.
    @Optional()
    private readonly approveParentLinkUseCase?: ApproveParentLinkUseCase,
    @Optional()
    private readonly listPendingParentLinksUseCase?: ListPendingParentLinksUseCase,
  ) {}

  getProfile(authUser: AuthUser): Promise<UserProfileView> {
    return this.getMyProfile.execute(authUser);
  }

  updateProfile(
    authUser: AuthUser,
    command: UpdateProfileCommand,
  ): Promise<UserProfileView> {
    return this.updateMyProfile.execute(authUser, command);
  }

  listChildren(authUser: AuthUser): Promise<ChildSummary[]> {
    return this.getMyChildren.execute(authUser);
  }

  listPendingParentLinks(authUser: AuthUser): Promise<PendingParentLink[]> {
    if (!this.listPendingParentLinksUseCase) {
      throw new Error('ListPendingParentLinksUseCase is not wired');
    }
    return this.listPendingParentLinksUseCase.execute(authUser);
  }

  approveParentLink(authUser: AuthUser, linkId: string): Promise<ChildSummary> {
    if (!this.approveParentLinkUseCase) {
      throw new Error('ApproveParentLinkUseCase is not wired');
    }
    return this.approveParentLinkUseCase.execute(authUser, linkId);
  }

  studentSnapshot(studentId: string): Promise<StudentSnapshotRecord> {
    return this.getStudentSnapshot.execute(studentId);
  }

  /** Batch snapshot lookup (#28): one query; unknown ids are omitted. */
  studentSnapshots(
    studentIds: string[],
  ): Promise<Map<string, StudentSnapshotRecord>> {
    return this.getStudentSnapshot.executeMany(studentIds);
  }

  listCohortStudentIds(
    grade: number,
    track: string | null,
    excludeStudentId: string,
  ): Promise<string[]> {
    return this.listCohortIds.execute(grade, track, excludeStudentId);
  }

  requireLinkedChild(
    authUser: AuthUser,
    studentId: string,
  ): Promise<ChildSummary> {
    return this.requireLinkedChildUseCase.execute(authUser, studentId);
  }

  getStudyTarget(studentId: string): Promise<number | null> {
    return this.getStudyTargetUseCase.execute(studentId);
  }

  updateStudyTarget(authUser: AuthUser, minutes: number): Promise<number> {
    return this.updateStudyTargetUseCase.execute(authUser, minutes);
  }

  async userRole(userId: string): Promise<AuthUser['role'] | null> {
    if (!this.getUserRole) return null;
    return this.getUserRole.execute(userId);
  }

  async displayName(userId: string): Promise<string> {
    if (!this.getUserContact) return 'کاربر Novis';
    const contact = await this.getUserContact.execute(userId);
    return contact?.fullName?.trim() || 'کاربر Novis';
  }
}
