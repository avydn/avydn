import { ProfileDomainError } from '../domain/profile.errors';
import { ApproveParentLinkUseCase } from './approve-parent-link.use-case';
import { GetMyChildrenUseCase } from './get-my-children.use-case';
import { GetMyProfileUseCase } from './get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './get-student-snapshot.use-case';
import { ListCohortStudentIdsUseCase } from './list-cohort-student-ids.use-case';
import { ListPendingParentLinksUseCase } from './list-pending-parent-links.use-case';
import { RequireLinkedChildUseCase } from './require-linked-child.use-case';
import { UpdateMyProfileUseCase } from './update-my-profile.use-case';
import { InMemoryInviteAttemptStore } from '../infrastructure/invite-attempts/in-memory-invite-attempt-store';
import { INVITE_ATTEMPT_LIMIT } from '../infrastructure/invite-attempts/invite-attempt-store';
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
  let approveParentLink: ApproveParentLinkUseCase;
  let listPendingParentLinks: ListPendingParentLinksUseCase;

  beforeEach(() => {
    repo = new InMemoryProfileRepository();
    getMyProfile = new GetMyProfileUseCase(repo);
    updateMyProfile = new UpdateMyProfileUseCase(
      repo,
      new InMemoryInviteAttemptStore(),
    );
    getMyChildren = new GetMyChildrenUseCase(repo);
    getStudentSnapshot = new GetStudentSnapshotUseCase(repo);
    listCohortIds = new ListCohortStudentIdsUseCase(repo);
    requireLinkedChild = new RequireLinkedChildUseCase(repo);
    approveParentLink = new ApproveParentLinkUseCase(repo);
    listPendingParentLinks = new ListPendingParentLinksUseCase(repo);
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
      expect(view.student?.inviteCode).toMatch(/^NOVIS-[A-Z0-9]{8}$/);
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
    const parentAuth = {
      id: '22222222-2222-2222-2222-222222222222',
      role: 'parent' as const,
      email: 'parent@novis.app',
      status: 'pending',
    };

    function seedStudentWithCode(inviteCode: string) {
      const student = makeStudentUser({
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode,
          schoolName: null,
          birthYear: null,
          profileCompletedAt: new Date(),
        },
      });
      repo.seed(student);
      repo.seed(makeParentUser());
      return student;
    }

    it('links parent to child via a legacy 4-character invite code, pending approval (#23)', async () => {
      const student = seedStudentWithCode('NOVIS-9A2K');

      const view = await updateMyProfile.execute(parentAuth, {
        fullName: 'سارا محمدی',
        childInviteCode: 'novis-9a2k',
      });

      expect(view.parent?.completed).toBe(true);
      expect(view.parent?.linkedChildrenCount).toBe(1);

      const children = await getMyChildren.execute({
        ...parentAuth,
        status: 'active',
      });
      expect(children).toHaveLength(1);
      expect(children[0]?.id).toBe(student.id);
      expect(children[0]?.linkId).toBeTruthy();
      // Pending: no child-data access until the student approves (#23), and
      // the pending summary withholds email + inviteCode (review fix).
      expect(children[0]?.verifiedAt).toBeNull();
      expect(children[0]?.email).toBeNull();
      expect(children[0]?.inviteCode).toBeNull();
      expect(children[0]?.fullName).toBe(student.fullName);
      await expect(
        requireLinkedChild.execute(
          { ...parentAuth, status: 'active' },
          student.id,
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('links parent to child via an 8-character invite code, pending approval (#23)', async () => {
      const student = seedStudentWithCode('NOVIS-9A2K4B8C');

      await updateMyProfile.execute(parentAuth, {
        fullName: 'سارا محمدی',
        childInviteCode: 'NOVIS-9A2K4B8C',
      });

      const children = await getMyChildren.execute({
        ...parentAuth,
        status: 'active',
      });
      expect(children[0]?.verifiedAt).toBeNull();
      expect(student.id).toBe(children[0]?.id);
    });

    it('rejects unknown invite codes', async () => {
      repo.seed(makeParentUser());

      await expect(
        updateMyProfile.execute(parentAuth, {
          fullName: 'سارا محمدی',
          childInviteCode: 'NOVIS-ZZZZZZZZ',
        }),
      ).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
    });

    it('locks the parent after 5 failed invite attempts; the 6th is TOO_MANY_ATTEMPTS even with the right code (#23)', async () => {
      seedStudentWithCode('NOVIS-9A2K4B8C');

      for (let i = 0; i < INVITE_ATTEMPT_LIMIT; i += 1) {
        await expect(
          updateMyProfile.execute(parentAuth, {
            fullName: 'سارا محمدی',
            childInviteCode: 'NOVIS-ZZZZZZZZ',
          }),
        ).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
      }

      await expect(
        updateMyProfile.execute(parentAuth, {
          fullName: 'سارا محمدی',
          childInviteCode: 'NOVIS-9A2K4B8C',
        }),
      ).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    });

    it('a successful link resets the failed-attempt counter (#23)', async () => {
      seedStudentWithCode('NOVIS-9A2K4B8C');

      for (let i = 0; i < INVITE_ATTEMPT_LIMIT - 1; i += 1) {
        await expect(
          updateMyProfile.execute(parentAuth, {
            fullName: 'سارا محمدی',
            childInviteCode: 'NOVIS-ZZZZZZZZ',
          }),
        ).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
      }

      await updateMyProfile.execute(parentAuth, {
        fullName: 'سارا محمدی',
        childInviteCode: 'NOVIS-9A2K4B8C',
      });

      // Counter was reset: another LIMIT-1 failures still do not lock.
      for (let i = 0; i < INVITE_ATTEMPT_LIMIT - 1; i += 1) {
        await expect(
          updateMyProfile.execute(parentAuth, {
            fullName: 'سارا محمدی',
            childInviteCode: 'NOVIS-ZZZZZZZZ',
          }),
        ).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
      }
    });
  });

  describe('ApproveParentLinkUseCase / pending requests (#23)', () => {
    const studentAuth = {
      id: '11111111-1111-1111-1111-111111111111',
      role: 'student' as const,
      email: 'student@novis.app',
      status: 'active',
    };

    async function seedPendingLink() {
      const student = makeStudentUser({
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode: 'NOVIS-9A2K4B8C',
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
          status: 'pending',
        },
        { fullName: 'سارا محمدی', childInviteCode: 'NOVIS-9A2K4B8C' },
      );
      const [child] = await repo.listChildren(parent.id);
      return { student, parent, linkId: child.linkId };
    }

    it('lists pending requests for the student and empties after approval', async () => {
      const { parent, linkId } = await seedPendingLink();

      const pending = await listPendingParentLinks.execute(studentAuth);
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({
        linkId,
        parentId: parent.id,
        parentFullName: 'سارا محمدی',
      });

      await approveParentLink.execute(studentAuth, linkId);

      await expect(
        listPendingParentLinks.execute(studentAuth),
      ).resolves.toEqual([]);
    });

    it('approval grants requireLinkedChild access and is idempotent', async () => {
      const { student, parent, linkId } = await seedPendingLink();
      const parentAuth = {
        id: parent.id,
        role: 'parent' as const,
        email: parent.email,
        status: 'active',
      };

      await expect(
        requireLinkedChild.execute(parentAuth, student.id),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      const approved = await approveParentLink.execute(studentAuth, linkId);
      expect(approved.verifiedAt).not.toBeNull();
      // Verified summaries keep the full fields (review fix parity).
      expect(approved.email).toBe(student.email);
      expect(approved.inviteCode).toBe('NOVIS-9A2K4B8C');

      await expect(
        requireLinkedChild.execute(parentAuth, student.id),
      ).resolves.toMatchObject({ id: student.id });

      const again = await approveParentLink.execute(studentAuth, linkId);
      expect(again.verifiedAt?.toISOString()).toBe(
        approved.verifiedAt?.toISOString(),
      );
    });

    it("forbids non-students and approving another student's link", async () => {
      const { parent, linkId } = await seedPendingLink();

      await expect(
        approveParentLink.execute(
          {
            id: parent.id,
            role: 'parent',
            email: parent.email,
            status: 'active',
          },
          linkId,
        ),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      await expect(
        approveParentLink.execute(
          { ...studentAuth, id: '99999999-9999-9999-9999-999999999999' },
          linkId,
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      await expect(
        listPendingParentLinks.execute({
          id: parent.id,
          role: 'parent',
          email: parent.email,
          status: 'active',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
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

    it('executeMany batches deduped ids in one query and omits non-students (#28)', async () => {
      repo.seed(makeStudentUser({ fullName: 'آوا محمدی' }));
      repo.seed(
        makeStudentUser({
          id: '33333333-3333-3333-3333-333333333333',
          email: 'peer@novis.app',
          fullName: 'بهار احمدی',
        }),
      );
      repo.seed(makeParentUser());
      const findMany = jest.spyOn(repo, 'findStudentSnapshots');

      const snapshots = await getStudentSnapshot.executeMany([
        '11111111-1111-1111-1111-111111111111',
        '33333333-3333-3333-3333-333333333333',
        '11111111-1111-1111-1111-111111111111',
        '22222222-2222-2222-2222-222222222222',
        '99999999-9999-9999-9999-999999999999',
      ]);

      expect(findMany).toHaveBeenCalledTimes(1);
      expect(findMany).toHaveBeenCalledWith([
        '11111111-1111-1111-1111-111111111111',
        '33333333-3333-3333-3333-333333333333',
        '22222222-2222-2222-2222-222222222222',
        '99999999-9999-9999-9999-999999999999',
      ]);
      expect([...snapshots.keys()]).toEqual([
        '11111111-1111-1111-1111-111111111111',
        '33333333-3333-3333-3333-333333333333',
      ]);
      expect(
        snapshots.get('33333333-3333-3333-3333-333333333333'),
      ).toMatchObject({ fullName: 'بهار احمدی' });
      await expect(getStudentSnapshot.executeMany([])).resolves.toEqual(
        new Map(),
      );
      expect(findMany).toHaveBeenCalledTimes(1);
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
      // #23: the link only counts once the student approves it.
      const [pending] = await repo.listChildren(parent.id);
      await approveParentLink.execute(
        {
          id: student.id,
          role: 'student',
          email: student.email,
          status: 'active',
        },
        pending.linkId,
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
