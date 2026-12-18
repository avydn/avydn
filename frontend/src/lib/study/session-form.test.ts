import { describe, expect, it } from "vitest";
import {
  isStudySession,
  prefillFromSession,
  resolveSessionInitial,
  toApiSource,
} from "./session-form";
import type { StudySession, StudySource } from "./types";

function session(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: "session-1",
    studentId: "student-1",
    subject: "math",
    topic: "معادله درجه دو",
    taskId: "task-1",
    startedAt: "2026-12-15T07:00:00.000Z",
    endedAt: null,
    durationMinutes: 45,
    focusScore: 4,
    source: "manual",
    note: "تمرین",
    createdAt: "2026-12-15T08:00:00.000Z",
    ...overrides,
  };
}

describe("isStudySession", () => {
  it("detects a persisted session by its id", () => {
    expect(isStudySession(session())).toBe(true);
  });

  it("does not treat a timer prefill as a session even with shared fields", () => {
    const prefill = {
      subject: "math",
      startedAt: "2026-12-15T07:00:00.000Z",
      durationMinutes: 30,
      source: "timer" as const,
    };
    expect(isStudySession(prefill)).toBe(false);
  });

  it("handles empty values", () => {
    expect(isStudySession(null)).toBe(false);
    expect(isStudySession(undefined)).toBe(false);
  });
});

describe("prefillFromSession", () => {
  it("maps a task-linked session to manual (the API rejects task)", () => {
    expect(prefillFromSession(session({ source: "task" })).source).toBe(
      "manual",
    );
  });

  it.each(["manual", "timer", "pomodoro"] as StudySource[])(
    "preserves the %s source",
    (source) => {
      expect(prefillFromSession(session({ source })).source).toBe(source);
    },
  );

  it("carries the session fields into the form defaults", () => {
    expect(prefillFromSession(session())).toEqual({
      subject: "math",
      topic: "معادله درجه دو",
      taskId: "task-1",
      startedAt: "2026-12-15T07:00:00.000Z",
      endedAt: null,
      durationMinutes: 45,
      focusScore: 4,
      source: "manual",
      note: "تمرین",
    });
  });

  it("normalizes nullable fields", () => {
    const prefill = prefillFromSession(
      session({ topic: null, taskId: null, focusScore: null, note: null }),
    );
    expect(prefill.topic).toBe("");
    expect(prefill.taskId).toBeNull();
    expect(prefill.focusScore).toBeNull();
    expect(prefill.note).toBe("");
  });
});

describe("resolveSessionInitial", () => {
  it("edits a persisted session through prefillFromSession", () => {
    const result = resolveSessionInitial(session({ source: "task" }));
    expect(result.editing).toBe(true);
    expect(result.source?.source).toBe("manual");
  });

  it("keeps a prefill unchanged and does not enter edit mode", () => {
    const prefill = {
      subject: "math",
      startedAt: "2026-12-15T07:00:00.000Z",
      durationMinutes: 30,
      source: "timer" as const,
    };
    const result = resolveSessionInitial(prefill);
    expect(result.editing).toBe(false);
    expect(result.source).toBe(prefill);
    expect(result.source?.source).toBe("timer");
  });

  it("returns an empty result for a new session", () => {
    expect(resolveSessionInitial(null)).toEqual({
      source: null,
      editing: false,
    });
    expect(resolveSessionInitial(undefined)).toEqual({
      source: null,
      editing: false,
    });
  });
});

describe("toApiSource", () => {
  it("clamps task to manual", () => {
    expect(toApiSource("task")).toBe("manual");
  });

  it.each(["manual", "timer", "pomodoro"] as const)(
    "keeps the %s source",
    (source) => {
      expect(toApiSource(source)).toBe(source);
    },
  );

  it("defaults missing values to manual", () => {
    expect(toApiSource(undefined)).toBe("manual");
    expect(toApiSource(null)).toBe("manual");
  });
});
