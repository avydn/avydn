import { describe, expect, it } from "vitest";
import { GRADES, SUBJECTS, getSubjectsForGrade } from "@/lib/curriculum";
import {
  plannerSubjectOptions,
  plannerSubjectSections,
  selectedSubjectChips,
  toggleFocusSubject,
} from "./subject-options";

describe("planner subject options (#203)", () => {
  it("exposes exactly the subjects the curriculum allows for every grade", () => {
    for (const { value } of GRADES) {
      const expected = getSubjectsForGrade(value);
      const actual = plannerSubjectOptions(value).map((option) => option.id);
      expect(new Set(actual)).toEqual(new Set(expected));
      expect(actual).toHaveLength(expected.length);
    }
  });

  it("keeps grade/track filtering instead of a fixed first ten", () => {
    expect(plannerSubjectOptions(10, "math-physics").map((option) => option.id)).toContain(
      "physics",
    );
    expect(plannerSubjectOptions(10, "experimental").map((option) => option.id)).toContain(
      "biology",
    );
    expect(plannerSubjectOptions(1).map((option) => option.id)).not.toContain("physics");
    expect(plannerSubjectOptions(10, "math-physics").length).toBeGreaterThan(10);
  });

  it("shows every subject grouped by stage when the grade is unknown", () => {
    const sections = plannerSubjectSections();
    const ids = sections.flatMap((section) => section.subjects.map((subject) => subject.id));
    expect(sections.map((section) => section.key)).toEqual([
      "elementary",
      "lower-secondary",
      "upper-secondary",
    ]);
    expect(ids).toHaveLength(SUBJECTS.length);
    expect(new Set(ids).size).toBe(SUBJECTS.length);
    expect(sections.every((section) => section.subjects.length > 0)).toBe(true);
  });

  it("labels the filtered section with the grade name", () => {
    const sections = plannerSubjectSections(10, "experimental");
    expect(sections).toHaveLength(1);
    expect(sections[0].label).toBe("درس‌های پایه دهم");
  });
});

describe("selected focus subject chips (#203)", () => {
  it("returns selected subjects in curriculum order and ignores unknown ids", () => {
    const chips = selectedSubjectChips(["physics", "persian", "persian", "legacy-subject"]);
    expect(chips.map((chip) => chip.id)).toEqual(["persian", "physics"]);
  });

  it("handles an empty selection", () => {
    expect(selectedSubjectChips(undefined)).toEqual([]);
    expect(selectedSubjectChips([])).toEqual([]);
  });

  it("toggles without mutating the previous selection", () => {
    const initial = ["persian"];
    expect(toggleFocusSubject(initial, "math")).toEqual(["persian", "math"]);
    expect(toggleFocusSubject(["persian", "math"], "persian")).toEqual(["math"]);
    expect(initial).toEqual(["persian"]);
    expect(toggleFocusSubject(undefined, "math")).toEqual(["math"]);
  });
});
