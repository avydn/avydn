import { describe, expect, it } from "vitest";
import { SUBJECTS, getSubjectLabel, isSubjectId } from "./subjects";
import type { SubjectId } from "./types";

describe("curriculum subjects catalog", () => {
  it("has unique ids and non-empty labels", () => {
    const ids = SUBJECTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const subject of SUBJECTS) {
      expect(subject.id.trim()).not.toBe("");
      expect(subject.label.trim()).not.toBe("");
    }
    expect(ids.length).toBeGreaterThan(0);
  });

  it("resolves known labels and falls back to درس", () => {
    expect(getSubjectLabel("persian")).toBe("فارسی");
    expect(getSubjectLabel("math")).toBe("ریاضی");
    expect(getSubjectLabel("not-a-subject" as SubjectId)).toBe("درس");
  });

  it("type-guards subject ids", () => {
    expect(isSubjectId("physics")).toBe(true);
    expect(isSubjectId("alchemy")).toBe(false);
    expect(isSubjectId("")).toBe(false);
  });
});
