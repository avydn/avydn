import {
  STUDY_API_SOURCES,
  type CreateStudySessionInput,
  type StudyApiSource,
  type StudySession,
  type StudySource,
} from "./types";

export type SessionPrefill = Omit<Partial<CreateStudySessionInput>, "subject"> & {
  subject?: string;
};

/** A real persisted session carries an `id`; a prefill never does. */
export function isStudySession(
  initial: SessionPrefill | StudySession | null | undefined,
): initial is StudySession {
  return Boolean(initial && "id" in initial);
}

/**
 * Maps a persisted session to form defaults. `task` is server-derived and not
 * accepted by the API, so it is edited as `manual` (same rule as the backend).
 */
export function prefillFromSession(session: StudySession): SessionPrefill {
  return {
    subject: session.subject,
    topic: session.topic ?? "",
    taskId: session.taskId ?? null,
    startedAt: session.startedAt,
    endedAt: session.endedAt ?? null,
    durationMinutes: session.durationMinutes,
    focusScore: session.focusScore ?? null,
    source: session.source === "task" ? "manual" : session.source,
    note: session.note ?? "",
  };
}

/**
 * Single classification point for the form's `initial` prop: a `StudySession`
 * is edited through `prefillFromSession`, a `SessionPrefill` is used as-is.
 */
export function resolveSessionInitial(
  initial: SessionPrefill | StudySession | null | undefined,
): { source: SessionPrefill | null; editing: boolean } {
  if (isStudySession(initial)) {
    return { source: prefillFromSession(initial), editing: true };
  }
  return { source: initial ?? null, editing: false };
}

/** Defensive clamp: never send a source the API rejects (e.g. `task`). */
export function toApiSource(
  source: StudySource | string | null | undefined,
): StudyApiSource {
  return source &&
    (STUDY_API_SOURCES as readonly string[]).includes(source)
    ? (source as StudyApiSource)
    : "manual";
}
