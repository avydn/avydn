import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/reports", () => ({
  getReportCard: vi.fn(),
  getRankEstimate: vi.fn(),
}));

import { getRankEstimate, getReportCard } from "@/lib/api/reports";
import type { StudentSelectionInput } from "./student-selection";
import type { RankEstimate, ReportCard } from "./types";
import { loadReportForStudent, planReportsWorkspace } from "./workspace-plan";

const card: ReportCard = {
  student: { id: "child-1", fullName: "سارا محمدی", grade: 10, track: null },
  period: { from: "2026-01-01", to: "2026-01-31", label: "دی ۱۴۰۴" },
  exams: [],
  subjects: [],
  study: { totalMinutes: 0, dailyAverage: 0, activeDays: 0, targetMinutes: null },
  topics: { strong: [], weak: [] },
  rank: null,
  generatedAt: "2026-01-31T00:00:00.000Z",
};

const estimate: RankEstimate = {
  enabled: false,
  reason: "disabled",
  required: {},
};

const mockedGetReportCard = vi.mocked(getReportCard);
const mockedGetRankEstimate = vi.mocked(getRankEstimate);

const parent: StudentSelectionInput = {
  role: "parent",
  userId: "parent-1",
  childIds: ["child-1"],
  childrenResolved: true,
  current: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetReportCard.mockResolvedValue(card);
  mockedGetRankEstimate.mockResolvedValue(estimate);
});

describe("planReportsWorkspace (#204)", () => {
  it("requests the single child's id and never the parent's", () => {
    const plan = planReportsWorkspace(parent);

    expect(plan.requestStudentId).toBe("child-1");
    expect(plan.requestStudentId).not.toBe(parent.userId);
    expect(plan.emptyState).toBe("none");
  });

  it("waits for the children list before choosing an id", () => {
    const plan = planReportsWorkspace({
      ...parent,
      childIds: [],
      childrenResolved: false,
    });

    expect(plan).toEqual({
      requestStudentId: null,
      loadingChildren: true,
      emptyState: "none",
    });
  });

  it("decides the empty state for a parent without children", () => {
    const plan = planReportsWorkspace({ ...parent, childIds: [] });

    expect(plan).toEqual({
      requestStudentId: null,
      loadingChildren: false,
      emptyState: "no-children",
    });
  });

  it("keeps the selector choice and the request in agreement", () => {
    const plan = planReportsWorkspace({
      ...parent,
      childIds: ["child-1", "child-2"],
      current: "child-2",
    });

    expect(plan.requestStudentId).toBe("child-2");
  });

  it("drops a stale selector choice that is not in the children list", () => {
    const plan = planReportsWorkspace({ ...parent, current: "child-9" });

    expect(plan.requestStudentId).toBe("child-1");
  });

  it("uses the user's own id for non-parent roles", () => {
    const plan = planReportsWorkspace({
      role: "student",
      userId: "student-1",
      childIds: [],
      childrenResolved: false,
      current: null,
    });

    expect(plan.requestStudentId).toBe("student-1");
    expect(plan.emptyState).toBe("none");
  });
});

describe("loadReportForStudent (#204)", () => {
  it("calls the report API with the planned child id", async () => {
    const plan = planReportsWorkspace(parent);
    const period = { from: "2026-01-01", to: "2026-01-31" };

    const result = await loadReportForStudent(plan.requestStudentId, period, "parent");

    expect(mockedGetReportCard).toHaveBeenCalledWith("child-1", period);
    expect(mockedGetReportCard).not.toHaveBeenCalledWith("parent-1", expect.anything());
    expect(mockedGetRankEstimate).not.toHaveBeenCalled();
    expect(result?.card).toBe(card);
  });

  it("makes no request when there is no child", async () => {
    const plan = planReportsWorkspace({ ...parent, childIds: [] });

    const result = await loadReportForStudent(plan.requestStudentId, {}, "parent");

    expect(plan.emptyState).toBe("no-children");
    expect(result).toBeNull();
    expect(mockedGetReportCard).not.toHaveBeenCalled();
  });

  it("loads the rank estimate for non-parent roles", async () => {
    const result = await loadReportForStudent("student-1", {}, "student");

    expect(mockedGetReportCard).toHaveBeenCalledWith("student-1", {});
    expect(mockedGetRankEstimate).toHaveBeenCalled();
    expect(result?.estimate).toEqual(estimate);
  });
});
