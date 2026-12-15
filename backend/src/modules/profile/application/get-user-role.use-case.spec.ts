import { GetUserRoleUseCase } from './get-user-role.use-case';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from '../testing/in-memory-profile.repository';

describe('GetUserRoleUseCase (#54 creator-role lookup)', () => {
  it('returns the stored role for known users', async () => {
    const repo = new InMemoryProfileRepository();
    const student = makeStudentUser();
    const parent = makeParentUser();
    repo.seed(student);
    repo.seed(parent);

    const useCase = new GetUserRoleUseCase(repo);
    await expect(useCase.execute(student.id)).resolves.toBe('student');
    await expect(useCase.execute(parent.id)).resolves.toBe('parent');
  });

  it('returns null for unknown users (fail-closed for callers)', async () => {
    const repo = new InMemoryProfileRepository();
    const useCase = new GetUserRoleUseCase(repo);
    await expect(
      useCase.execute('00000000-0000-0000-0000-000000000000'),
    ).resolves.toBeNull();
  });
});
