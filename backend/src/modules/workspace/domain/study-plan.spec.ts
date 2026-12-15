import { WorkspaceDomainError } from './workspace.errors';
import {
  assertApplyEligible,
  normalizeDailyMinutes,
  normalizeDaysOff,
  normalizeWeekStart,
  validatePlanItems,
  type StudyPlanRecord,
} from './study-plan';
import { parseAgentPlan } from './plan-validation';

const WEEK = '2026-12-12'; // Saturday
const constraints = { dailyMinutes: 120, daysOff: [5] };

function item(day: string, durationMinutes = 30, extra = {}) {
  return {
    day,
    subject: 'math',
    title: 'مرور تمرینها',
    durationMinutes,
    ...extra,
  };
}

describe('study plan domain', () => {
  it('normalizes the week start to Saturday', () => {
    expect(normalizeWeekStart('2026-12-16')).toBe(WEEK);
    expect(normalizeDaysOff([6, 6, 1])).toEqual([1, 6]);
    expect(normalizeDailyMinutes(undefined)).toBe(60);
    expect(() => normalizeDailyMinutes(10)).toThrow(WorkspaceDomainError);
  });

  it('accepts a valid plan and clamps sort order', () => {
    const result = validatePlanItems(
      [item(WEEK), item(WEEK, 60)],
      WEEK,
      constraints,
    );
    expect(result).toHaveLength(2);
    expect(result.map((entry) => entry.sortOrder)).toEqual([0, 1]);
  });

  it('rejects days off, over-capacity days and more than three items', () => {
    const friday = '2026-12-18'; // index 6, not in daysOff here
    expect(() =>
      validatePlanItems(
        [item('2026-12-17', 30)], // Thursday index 5 = day off
        WEEK,
        constraints,
      ),
    ).toThrow(WorkspaceDomainError);
    expect(() =>
      validatePlanItems([item(WEEK, 130)], WEEK, constraints),
    ).toThrow(WorkspaceDomainError);
    expect(() =>
      validatePlanItems(
        [item(friday), item(friday), item(friday), item(friday)],
        WEEK,
        {
          dailyMinutes: 480,
          daysOff: [],
        },
      ),
    ).toThrow(WorkspaceDomainError);
  });

  it('rejects items outside the week and unknown subjects', () => {
    expect(() =>
      validatePlanItems([item('2026-12-19')], WEEK, constraints),
    ).toThrow(WorkspaceDomainError);
    expect(() =>
      validatePlanItems(
        [{ ...item(WEEK), subject: 'not-a-subject' }],
        WEEK,
        constraints,
      ),
    ).toThrow(WorkspaceDomainError);
  });

  it('only allows applying drafts', () => {
    const plan = {
      id: 'p1',
      status: 'draft',
    } as unknown as StudyPlanRecord;
    expect(() => assertApplyEligible(plan)).not.toThrow();
    expect(() => assertApplyEligible({ ...plan, status: 'active' })).toThrow(
      WorkspaceDomainError,
    );
  });
});

describe('plan validation', () => {
  it('parses and normalizes agent JSON', () => {
    const parsed = parseAgentPlan(
      JSON.stringify({
        title: '  برنامه هفته  ',
        items: [{ ...item(WEEK), durationMinutes: '45' }],
      }),
      WEEK,
      constraints,
    );
    expect(parsed.title).toBe('برنامه هفته');
    expect(parsed.items[0]?.durationMinutes).toBe(45);
  });

  it('rejects bad JSON and invalid capacity', () => {
    expect(() => parseAgentPlan('not json', WEEK, constraints)).toThrow(
      WorkspaceDomainError,
    );
    expect(() =>
      parseAgentPlan(
        JSON.stringify({ title: 'برنامه', items: [item(WEEK, 200)] }),
        WEEK,
        constraints,
      ),
    ).toThrow(WorkspaceDomainError);
    expect(() =>
      parseAgentPlan(
        JSON.stringify({ title: 'برنامه', items: [] }),
        WEEK,
        constraints,
      ),
    ).toThrow(WorkspaceDomainError);
  });
});
