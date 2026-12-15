import { AnalyticsDomainError } from './analytics.errors';

export const WIDGET_IDS = [
  'greeting',
  'studyToday',
  'todayTasks',
  'activePlan',
  'weakTopics',
  'nextExam',
  'lastExamScore',
  'rankEstimate',
  'weeklyTrend',
  'tutorQuickAsk',
  'messagesUnread',
] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

export const DASHBOARD_PREFS_VERSION = 1 as const;

export type DashboardWidgetPref = {
  id: WidgetId;
  visible: boolean;
  order: number;
};

export type DashboardPrefs = {
  version: typeof DASHBOARD_PREFS_VERSION;
  widgets: DashboardWidgetPref[];
};

export function isWidgetId(value: unknown): value is WidgetId {
  return (
    typeof value === 'string' &&
    (WIDGET_IDS as readonly string[]).includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Server-side whitelist for persisted or client-provided preferences:
 * unknown ids are dropped, duplicates keep the first entry, entries are
 * ordered by their order hint, missing ids are appended with defaults and
 * order is clamped to a dense 0..n-1 range. Malformed JSON falls back to
 * the defaults instead of throwing.
 */
export function normalizeDashboardPrefs(raw: unknown): DashboardPrefs {
  const incoming =
    isRecord(raw) && Array.isArray(raw.widgets) ? raw.widgets : [];
  const kept = new Map<
    WidgetId,
    { visible: boolean; order: number; index: number }
  >();

  incoming.forEach((item, index) => {
    if (!isRecord(item) || !isWidgetId(item.id) || kept.has(item.id)) return;
    kept.set(item.id, {
      visible: typeof item.visible === 'boolean' ? item.visible : true,
      order:
        typeof item.order === 'number' && Number.isFinite(item.order)
          ? item.order
          : index,
      index,
    });
  });

  const ordered = [...kept.entries()]
    .sort(([, a], [, b]) => a.order - b.order || a.index - b.index)
    .map(([id, value]) => ({ id, visible: value.visible }));

  for (const id of WIDGET_IDS) {
    if (!kept.has(id)) ordered.push({ id, visible: true });
  }

  return {
    version: DASHBOARD_PREFS_VERSION,
    widgets: ordered.map((widget, order) => ({ ...widget, order })),
  };
}

export type DashboardPrefsInput = {
  widgets: { id: string; visible: boolean; order: number }[];
};

export function toDashboardPrefs(input: DashboardPrefsInput): DashboardPrefs {
  const unknown = input.widgets
    .map((widget) => widget.id)
    .filter((id) => !isWidgetId(id));

  if (unknown.length > 0) {
    throw new AnalyticsDomainError(
      'VALIDATION',
      `شناسه ویجت نامعتبر است: ${[...new Set(unknown)].join(', ')}`,
    );
  }

  return normalizeDashboardPrefs(input);
}
