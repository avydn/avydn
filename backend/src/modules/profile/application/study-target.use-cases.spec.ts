import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import { InMemoryProfileRepository } from '../testing/in-memory-profile.repository';
import { GetMyChildrenUseCase } from './get-my-children.use-case';
import { GetMyProfileUseCase } from './get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from './get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from './list-cohort-student-ids.use-case';
import { ProfileFacade } from './profile.facade';
import { RequireLinkedChildUseCase } from './require-linked-child.use-case';
import {
  STUDY_TARGET_MAX,
  STUDY_TARGET_MIN,
  UpdateStudyTargetUseCase,
} from './update-study-target.use-case';
import { UpdateMyProfileUseCase } from './update-my-profile.use-case';

const STUDENT: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};
const PARENT: AuthUser = {
  ...STUDENT,
  id: '22222222-2222-2222-2222-222222222222',
  role: 'parent',
};

describe('study target use cases', () => {
  let profiles: InMemoryProfileRepository;
  let update: UpdateStudyTargetUseCase;
  let get: GetStudyTargetUseCase;

  beforeEach(() => {
    profiles = new InMemoryProfileRepository();
    update = new UpdateStudyTargetUseCase(profiles);
    get = new GetStudyTargetUseCase(profiles);
  });

  it('returns null before a target is set', async () => {
    await expect(get.execute(STUDENT.id)).resolves.toBeNull();
  });

  it('round-trips a valid weekly target', async () => {
    await expect(update.execute(STUDENT, 420)).resolves.toBe(420);
    await expect(get.execute(STUDENT.id)).resolves.toBe(420);
  });

  it.each([STUDY_TARGET_MIN - 1, STUDY_TARGET_MAX + 1, 0, Number.NaN])(
    'rejects the out-of-range value %s',
    async (minutes) => {
      await expect(update.execute(STUDENT, minutes)).rejects.toMatchObject({
        code: 'VALIDATION',
      });
      await expect(get.execute(STUDENT.id)).resolves.toBeNull();
    },
  );

  it('accepts both boundary values', async () => {
    await expect(update.execute(STUDENT, STUDY_TARGET_MIN)).resolves.toBe(
      STUDY_TARGET_MIN,
    );
    await expect(update.execute(STUDENT, STUDY_TARGET_MAX)).resolves.toBe(
      STUDY_TARGET_MAX,
    );
  });

  it('denies a parent and leaves the stored value unchanged', async () => {
    await update.execute(STUDENT, 300);
    await expect(update.execute(PARENT, 600)).rejects.toBeInstanceOf(
      ProfileDomainError,
    );
    await expect(update.execute(PARENT, 600)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(get.execute(STUDENT.id)).resolves.toBe(300);
  });

  it('exposes study targets through the public facade', async () => {
    const facade = new ProfileFacade(
      new GetMyProfileUseCase(profiles),
      new UpdateMyProfileUseCase(profiles),
      new GetMyChildrenUseCase(profiles),
      new GetStudentSnapshotUseCase(profiles),
      new ListCohortStudentIdsUseCase(profiles),
      new RequireLinkedChildUseCase(profiles),
      get,
      update,
    );

    await expect(facade.updateStudyTarget(STUDENT, 540)).resolves.toBe(540);
    await expect(facade.getStudyTarget(STUDENT.id)).resolves.toBe(540);
    await expect(facade.updateStudyTarget(PARENT, 540)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
