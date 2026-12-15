import { AnalyticsDomainError } from './analytics.errors';
import {
  WIDGET_IDS,
  normalizeDashboardPrefs,
  toDashboardPrefs,
} from './dashboard-prefs';

describe('normalizeDashboardPrefs', () => {
  it('returns every widget visible in catalog order for empty input', () => {
    const prefs = normalizeDashboardPrefs(null);
    expect(prefs.version).toBe(1);
    expect(prefs.widgets.map((widget) => widget.id)).toEqual([...WIDGET_IDS]);
    expect(prefs.widgets.every((widget) => widget.visible)).toBe(true);
    expect(prefs.widgets.map((widget) => widget.order)).toEqual(
      WIDGET_IDS.map((_, index) => index),
    );
  });

  it('falls back to defaults for malformed stored JSON', () => {
    for (const raw of ['oops', 42, [], { widgets: 'nope' }, { widgets: [1] }]) {
      const prefs = normalizeDashboardPrefs(raw);
      expect(prefs.widgets).toHaveLength(WIDGET_IDS.length);
    }
  });

  it('drops unknown ids and appends missing ones', () => {
    const prefs = normalizeDashboardPrefs({
      widgets: [
        { id: 'studyToday', visible: false, order: 0 },
        { id: 'notAWidget', visible: true, order: 1 },
      ],
    });

    expect(prefs.widgets[0]).toEqual({
      id: 'studyToday',
      visible: false,
      order: 0,
    });
    expect(prefs.widgets.map((widget) => widget.id)).not.toContain(
      'notAWidget',
    );
    expect(prefs.widgets).toHaveLength(WIDGET_IDS.length);
    expect(prefs.widgets.map((widget) => widget.id)).toEqual(
      expect.arrayContaining([...WIDGET_IDS]),
    );
  });

  it('keeps the first duplicate id', () => {
    const prefs = normalizeDashboardPrefs({
      widgets: [
        { id: 'greeting', visible: false, order: 2 },
        { id: 'greeting', visible: true, order: 0 },
      ],
    });
    const greeting = prefs.widgets.filter((widget) => widget.id === 'greeting');
    expect(greeting).toHaveLength(1);
    expect(greeting[0].visible).toBe(false);
  });

  it('sorts by order and clamps to a dense 0..n-1 range', () => {
    const prefs = normalizeDashboardPrefs({
      widgets: [
        { id: 'weeklyTrend', visible: true, order: 500 },
        { id: 'greeting', visible: true, order: -10 },
      ],
    });

    expect(prefs.widgets[0].id).toBe('greeting');
    expect(prefs.widgets[1].id).toBe('weeklyTrend');
    expect(prefs.widgets.map((widget) => widget.order)).toEqual(
      WIDGET_IDS.map((_, index) => index),
    );
  });

  it('defaults malformed visible/order fields', () => {
    const prefs = normalizeDashboardPrefs({
      widgets: [{ id: 'nextExam', visible: 'yes', order: 'first' }],
    });
    expect(prefs.widgets[0]).toEqual({
      id: 'nextExam',
      visible: true,
      order: 0,
    });
  });
});

describe('toDashboardPrefs', () => {
  it('rejects unknown widget ids with a VALIDATION error', () => {
    try {
      toDashboardPrefs({
        widgets: [{ id: 'hackerWidget', visible: true, order: 0 }],
      });
      throw new Error('expected toDashboardPrefs to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AnalyticsDomainError);
      expect((error as AnalyticsDomainError).code).toBe('VALIDATION');
    }
  });

  it('normalizes a valid input', () => {
    const prefs = toDashboardPrefs({
      widgets: [{ id: 'weeklyTrend', visible: false, order: 3 }],
    });
    expect(prefs.widgets[0].id).toBe('weeklyTrend');
    expect(prefs.widgets[0].visible).toBe(false);
  });
});
