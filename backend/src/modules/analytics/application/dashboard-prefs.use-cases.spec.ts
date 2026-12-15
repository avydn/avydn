import type { AuthUser } from '../../../common/auth';
import { AnalyticsDomainError } from '../domain/analytics.errors';
import { InMemoryDashboardPrefsRepository } from '../testing/in-memory-dashboard-prefs.repository';
import { GetDashboardPrefsUseCase } from './get-dashboard-prefs.use-case';
import { UpdateDashboardPrefsUseCase } from './update-dashboard-prefs.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '22222222-2222-2222-2222-222222222222';

const student: AuthUser = {
  id: STUDENT_ID,
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};

const parent: AuthUser = {
  id: PARENT_ID,
  role: 'parent',
  email: 'parent@novis.app',
  status: 'active',
};

describe('dashboard prefs use cases', () => {
  let repository: InMemoryDashboardPrefsRepository;
  let getPrefs: GetDashboardPrefsUseCase;
  let updatePrefs: UpdateDashboardPrefsUseCase;

  beforeEach(() => {
    repository = new InMemoryDashboardPrefsRepository();
    getPrefs = new GetDashboardPrefsUseCase(repository);
    updatePrefs = new UpdateDashboardPrefsUseCase(repository);
  });

  it('normalizes stored preferences on read', async () => {
    repository.seed(STUDENT_ID, {
      version: 1,
      widgets: [{ id: 'greeting', visible: false, order: 9 }],
    });

    const prefs = await getPrefs.execute(student);
    expect(prefs.widgets[0]).toEqual({
      id: 'greeting',
      visible: false,
      order: 0,
    });
    expect(prefs.widgets).toHaveLength(11);
  });

  it('persists the normalized payload and round-trips it', async () => {
    const saved = await updatePrefs.execute(student, {
      widgets: [
        { id: 'messagesUnread', visible: true, order: 0 },
        { id: 'greeting', visible: false, order: 1 },
      ],
    });
    expect(saved.widgets[0].id).toBe('messagesUnread');
    expect(await getPrefs.execute(student)).toEqual(saved);
  });

  it('denies parents on read and write', async () => {
    await expect(getPrefs.execute(parent)).rejects.toBeInstanceOf(
      AnalyticsDomainError,
    );
    await expect(
      updatePrefs.execute(parent, { widgets: [] }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
