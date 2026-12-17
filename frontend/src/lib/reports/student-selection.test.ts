import { describe, expect, it } from "vitest";
import { resolveReportStudentId } from "./student-selection";

const parent = {
  role: "parent",
  userId: "parent-1",
  childIds: ["child-1"],
  childrenResolved: true,
  current: null,
};

describe("resolveReportStudentId (#117)", () => {
  it("defaults a parent with one child to that child", () => {
    expect(resolveReportStudentId(parent)).toBe("child-1");
  });

  it("defaults a parent with many children to the first child", () => {
    expect(
      resolveReportStudentId({ ...parent, childIds: ["child-1", "child-2"] }),
    ).toBe("child-1");
  });

  it("never falls back to the parent's own id while children are loading", () => {
    expect(
      resolveReportStudentId({
        ...parent,
        childIds: [],
        childrenResolved: false,
      }),
    ).toBeNull();
  });

  it("returns null for a parent with no children", () => {
    expect(resolveReportStudentId({ ...parent, childIds: [] })).toBeNull();
  });

  it("keeps the parent's explicit select choice", () => {
    expect(
      resolveReportStudentId({
        ...parent,
        childIds: ["child-1", "child-2"],
        current: "child-2",
      }),
    ).toBe("child-2");
  });

  it("drops a stale parent choice that is not in the children list", () => {
    expect(
      resolveReportStudentId({ ...parent, current: "child-9" }),
    ).toBe("child-1");
  });

  it("keeps the student's own id", () => {
    expect(
      resolveReportStudentId({
        role: "student",
        userId: "student-1",
        childIds: [],
        childrenResolved: false,
        current: null,
      }),
    ).toBe("student-1");
  });

  it("returns null before the user is known", () => {
    expect(
      resolveReportStudentId({
        role: undefined,
        userId: undefined,
        childIds: [],
        childrenResolved: false,
        current: null,
      }),
    ).toBeNull();
  });
});
