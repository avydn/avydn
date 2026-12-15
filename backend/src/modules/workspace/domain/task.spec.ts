import { tehranDayKey } from './dates';
import { buildTaskSummary } from './tracking';
import {
  applyStatusChange,
  compareTasks,
  validateCreateTask,
  validateUpdateTask,
} from './task';
import { WorkspaceDomainError } from './workspace.errors';
import { makeTaskRecord } from '../testing/in-memory-task.repository';

describe('task domain', () => {
  it('accepts a valid create payload with defaults', () => {
    expect(
      validateCreateTask({
        title: '  مرور ریاضی  ',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 45,
      }),
    ).toEqual({
      title: 'مرور ریاضی',
      description: null,
      subject: 'math',
      dueDate: '2026-08-20',
      estimatedMinutes: 45,
      priority: 'normal',
      kind: 'study',
    });
  });

  it('rejects a missing title and unknown subject', () => {
    expect(() =>
      validateCreateTask({
        title: ' ',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 30,
      }),
    ).toThrow(WorkspaceDomainError);

    expect(() =>
      validateCreateTask({
        title: 'تمرین',
        subject: 'unknown-subject',
        dueDate: '2026-08-20',
        estimatedMinutes: 30,
      }),
    ).toThrow(/درس/);
  });

  it('rejects estimated effort outside the allowed range', () => {
    expect(() =>
      validateCreateTask({
        title: 'تمرین',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 2,
      }),
    ).toThrow(/مدت مطالعه/);
  });

  it('patches title without requiring the rest of the create fields', () => {
    expect(validateUpdateTask({ title: '  جمع‌بندی  ' })).toEqual({
      title: 'جمع‌بندی',
    });
  });

  it('sorts by due date, then open status, then urgent priority, then exam kind', () => {
    const later = makeTaskRecord({
      id: '1',
      dueDate: new Date('2026-08-22T00:00:00.000Z'),
      priority: 'urgent',
    });
    const urgent = makeTaskRecord({
      id: '2',
      dueDate: new Date('2026-08-20T00:00:00.000Z'),
      priority: 'urgent',
      kind: 'study',
    });
    const exam = makeTaskRecord({
      id: '3',
      dueDate: new Date('2026-08-20T00:00:00.000Z'),
      priority: 'urgent',
      kind: 'exam',
    });
    const done = makeTaskRecord({
      id: '4',
      dueDate: new Date('2026-08-20T00:00:00.000Z'),
      priority: 'urgent',
      status: 'done',
      kind: 'exam',
    });
    const sorted = [later, done, urgent, exam].sort(compareTasks);
    expect(sorted.map((task) => task.id)).toEqual(['3', '2', '4', '1']);
  });

  it('sets completedAt when marking done and clears it when reopening', () => {
    const now = new Date('2026-08-19T12:00:00.000Z');
    const task = makeTaskRecord();
    expect(applyStatusChange(task, 'done', now)).toEqual({
      status: 'done',
      completedAt: now,
    });
    expect(
      applyStatusChange(
        { ...task, completedAt: now, status: 'done' },
        'todo',
        now,
      ),
    ).toEqual({ status: 'todo', completedAt: null });
  });
});

describe('task tracking', () => {
  it('counts overdue, today, and weekly progress in Tehran time', () => {
    const now = new Date('2026-08-19T10:00:00.000Z');
    const today = tehranDayKey(now);
    const tasks = [
      makeTaskRecord({
        dueDate: new Date('2026-08-18T00:00:00.000Z'),
        status: 'todo',
      }),
      makeTaskRecord({
        dueDate: new Date(`${today}T00:00:00.000Z`),
        status: 'in_progress',
        estimatedMinutes: 30,
      }),
      makeTaskRecord({
        dueDate: new Date('2026-08-21T00:00:00.000Z'),
        status: 'todo',
      }),
      makeTaskRecord({
        dueDate: new Date('2026-08-10T00:00:00.000Z'),
        status: 'done',
        completedAt: now,
      }),
    ];

    expect(buildTaskSummary(tasks, now)).toMatchObject({
      overdue: 1,
      dueToday: 1,
      dueThisWeek: 2,
      open: 3,
      completedThisWeek: 1,
      estimatedMinutesToday: 30,
    });
  });
});
