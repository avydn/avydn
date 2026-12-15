import { ProfileDomainError } from '../domain/profile.errors';
import { GetMyChildrenUseCase } from './get-my-children.use-case';
import { GetMyProfileUseCase } from './get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './get-student-snapshot.use-case';
import { ListCohortStudentIdsUseCase } from './list-cohort-student-ids.use-case';
import { RequireLinkedChildUseCase } from './require-linked-child.use-case';
import { UpdateMyProfileUseCase } from './update-my-profile.use-case';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from '../testing/in-memory-profile.repository';

describe('Profile use cases', () => {
  let repo: InMemoryProfileRepository;
  let getMyProfile: GetMyProfileUseCase;
  let updateMyProfile: UpdateMyProfileUseCase;
  let getMyChildren: GetMyChildrenUseCase;
  let getStudentSnapshot: GetStudentSnapshotUseCase;
  let listCohortIds: ListCohortStudentIdsUseCase;
  let requireLinkedChild: RequireLinkedChildUseCase;

  beforeEach(() => {
    repo = new InMemoryProfileRepository();
    getMyProfile = new GetMyProfileUseCase(repo);
    updateMyProfile = new UpdateMyProfileUseCase(repo);
    getMyChildren = new GetMyChildrenUseCase(repo);
    getStudentSnapshot = new GetStudentSnapshotUseCase(repo);
    listCohortIds = new ListCohortStudentIdsUseCase(repo);
    requireLinkedChild = new RequireLinkedChildUseCase(repo);
  });

  describe('GetMyProfileUseCase', () => {
    it('returns the current profile and ensures student shell', async () => {
      const student = makeStudentUser({ student: null });
      repo.seed(student);

      const view = await getMyProfile.execute({
        id: student.id,
        role: 'student',
        email: student.email,
        status: student.status,
      });

      expect(view.id).toBe(student.id);
      expect(view.student).toEqual(
        expect.objectContaining({ completed: false, subjects: [] }),
      );
    });

    it('throws when user is missing', async () => {
      await expect(
        getMyProfile.execute({
          id: '00000000-0000-0000-0000-000000000000',
          role: 'student',
          email: null,
          status: 'active',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('UpdateMyProfileUseCase — student', () => {
    it('completes student profile and allocates invite code', async () => {
      const student = makeStudentUser();
      repo.seed(student);

      const view = await updateMyProfile.execute(
        {
          id: student.id,
          role: 'student',
          email: student.email,
          status: student.status,
        },
        {
          fullName: 'آوا محمدی',
          phone: '09120000001',
          grade: 9,
          subjects: ['math', 'science'],
        },
      );

      expect(view.fullName).toBe('آوا محمدی');
      expect(view.phone).toBe('09120000001');
      expect(view.student?.completed).toBe(true);
      expect(view.student?.grade).toBe(9);
      expect(view.student?.inviteCode).toMatch(/^NOVIS-[A-Z0-9]{4}$/);
      expect(view.status).toBe('active');
    });

    it('requires track for grade 11', async () => {
      repo.seed(makeStudentUser());

      await expect(
        updateMyProfile.execute(
          {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'student',
            email: 'student@novis.app',
            status: 'pending',
          },
          {
            fullName: 'آوا محمدی',
            grade: 11,
            subjects: ['math'],
          },
        ),
      ).rejects.toBeInstanceOf(ProfileDomainError);
    });

    it('preserves existing invite code and profileCompletedAt on subsequent edits', async () => {
      const completedAt = new Date('2026-07-01T00:00:00.000Z');
      repo.seed(
        makeStudentUser({
          student: {
            grade: 9,
            track: null,
            subjects: ['math'],
            inviteCode: 'NOVIS-9A2K',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: completedAt,
          },
        }),
      );

      const view = await updateMyProfile.execute(
        {
          id: '11111111-1111-1111-1111-111111111111',
          role: 'student',
          email: 'student@novis.app',
          status: 'active',
        },
        {
          fullName: 'آوا محمدی',
          grade: 9,
          subjects: ['math', 'persian'],
        },
      );

      expect(view.student?.inviteCode).toBe('NOVIS-9A2K');
      expect(view.student?.subjects).toEqual(['math', 'persian']);
      expect(view.student?.completed).toBe(true);

      const stored = await repo.findByUserId(
        '11111111-1111-1111-1111-111111111111',
      );
      expect(stored?.student?.profileCompletedAt?.toISOString()).toBe(
        completedAt.toISOString(),
      );
    });

    it('rejects a phone number already used by another user', async () => {
      repo.seed(makeStudentUser());
      repo.seed(
        makeStudentUser({
          id: '44444444-4444-4444-4444-444444444444',
          email: 'other@novis.app',
          phone: '09120000099',
        }),
      );

      await expect(
        updateMyProfile.execute(
          {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'student',
            email: 'student@novis.app',
            status: 'pending',
          },
          {
            fullName: 'آوا محمدی',
            phone: '09120000099',
            grade: 9,
            subjects: ['math'],
          },
        ),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('clears academic track when moving below grade 10', async () => {
      repo.seed(
        makeStudentUser({
          student: {
            grade: 11,
            track: 'math-physics',
            subjects: ['math'],
            inviteCode: 'NOVIS-9A2K',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: new Date(),
          },
        }),
      );

      const view = await updateMyProfile.execute(
        {
          id: '11111111-1111-1111-1111-111111111111',
          role: 'student',
          email: 'student@novis.app',
          status: 'active',
        },
        {
          fullName: 'آوا محمدی',
          grade: 9,
          subjects: ['math'],
        },
      );

      expect(view.student?.grade).toBe(9);
      expect(view.student?.track).toBeNull();
    });
  });

  describe('UpdateMyProfileUseCase — parent', () => {
    it('links parent to child via invite code', async () => {
      const student = makeStudentUser({
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode: 'NOVIS-9A2K',
          schoolName: null,
          birthYear: null,
          profileCompletedAt: new Date(),
        },
      });
      const parent = makeParentUser();
      repo.seed(student);
      repo.seed(parent);

      const view = await updateMyProfile.execute(
        {
          id: parent.id,
          role: 'parent',
          email: parent.email,
          status: parent.status,
        },
        {
          fullName: 'سارا محمدی',
          childInviteCode: 'novis-9a2k',
        },
      );

      expect(view.parent?.completed).toBe(true);
      expect(view.parent?.linkedChildrenCount).toBe(1);

      const children = await getMyChildren.execute({
        id: parent.id,
        role: 'parent',
        email: parent.email,
        status: 'active',
      });
      expect(children).toHaveLength(1);
      expect(children[0]?.id).toBe(student.id);
      expect(children[0]?.inviteCode).toBe('NOVIS-9A2K');
    });

    it('rejects unknown invite codes', async () => {
      repo.seed(makeParentUser());

      await expect(
        updateMyProfile.execute(
          {
            id: '22222222-2222-2222-2222-222222222222',
            role: 'parent',
            email: 'parent@novis.app',
            status: 'pending',
          },
          {
            fullName: 'سارا محمدی',
            childInviteCode: 'NOVIS-ZZZZ',
          },
        ),
      ).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
    });
  });

  describe('GetMyChildrenUseCase', () => {
    it('forbids non-parent roles', async () => {
      await expect(
        getMyChildren.execute({
          id: '11111111-1111-1111-1111-111111111111',
          role: 'student',
          email: 'student@novis.app',
          status: 'active',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('GetStudentSnapshotUseCase', () => {
    it('returns the student snapshot', async () => {
      repo.seed(
        makeStudentUser({
          fullName: 'آوا محمدی',
          student: {
            grade: 9,
            track: null,
            subjects: ['math'],
            inviteCode: 'NOVIS-9A2K',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: new Date(),
          },
        }),
      );

      await expect(
        getStudentSnapshot.execute('11111111-1111-1111-1111-111111111111'),
      ).resolves.toMatchObject({
        id: '11111111-1111-1111-1111-111111111111',
        fullName: 'آوا محمدی',
        grade: 9,
        subjects: ['math'],
        inviteCode: 'NOVIS-9A2K',
      });
    });

    it('throws when the user is not a student', async () => {
      repo.seed(makeParentUser());
      await expect(
        getStudentSnapshot.execute('22222222-2222-2222-2222-222222222222'),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('ListCohortStudentIdsUseCase', () => {
    it('returns completed classmates and excludes the student', async () => {
      repo.seed(
        makeStudentUser({
          student: {
            grade: 9,
            track: null,
            subjects: ['math'],
            inviteCode: 'NOVIS-9A2K',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: new Date(),
          },
        }),
      );
      repo.seed(
        makeStudentUser({
          id: '33333333-3333-3333-3333-333333333333',
          email: 'peer@novis.app',
          student: {
            grade: 9,
            track: null,
            subjects: ['math'],
            inviteCode: 'NOVIS-PEER',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: new Date(),
          },
        }),
      );
      repo.seed(
        makeStudentUser({
          id: '44444444-4444-4444-4444-444444444444',
          email: 'other-grade@novis.app',
          student: {
            grade: 8,
            track: null,
            subjects: ['math'],
            inviteCode: 'NOVIS-G8',
            schoolName: null,
            birthYear: null,
            profileCompletedAt: new Date(),
          },
        }),
      );

      await expect(
        listCohortIds.execute(9, null, '11111111-1111-1111-1111-111111111111'),
      ).resolves.toEqual(['33333333-3333-3333-3333-333333333333']);
    });
  });

  describe('RequireLinkedChildUseCase', () => {
    it('returns the linked child for a parent', async () => {
      const student = makeStudentUser({
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode: 'NOVIS-9A2K',
          schoolName: null,
          birthYear: null,
          profileCompletedAt: new Date(),
        },
      });
      const parent = makeParentUser();
      repo.seed(student);
      repo.seed(parent);
      await updateMyProfile.execute(
        {
          id: parent.id,
          role: 'parent',
          email: parent.email,
          status: parent.status,
        },
        { fullName: 'سارا محمدی', childInviteCode: 'NOVIS-9A2K' },
      );

      const child = await requireLinkedChild.execute(
        {
          id: parent.id,
          role: 'parent',
          email: parent.email,
          status: 'active',
        },
        student.id,
      );
      expect(child.id).toBe(student.id);
    });

    it('forbids non-parents and unknown links', async () => {
      await expect(
        requireLinkedChild.execute(
          {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'student',
            email: 'student@novis.app',
            status: 'active',
          },
          '11111111-1111-1111-1111-111111111111',
        ),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      repo.seed(makeParentUser({ status: 'active' }));
      await expect(
        requireLinkedChild.execute(
          {
            id: '22222222-2222-2222-2222-222222222222',
            role: 'parent',
            email: 'parent@novis.app',
            status: 'active',
          },
          '11111111-1111-1111-1111-111111111111',
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });
});
