import { describe, expect, it } from "vitest";
import {
  PLAN_READ_ONLY_MESSAGES,
  PLAN_STATUS_LABELS,
  planEditState,
} from "./edit-state";
import type { StudyPlanStatus } from "./types";

describe("planEditState (#202)", () => {
  it("keeps drafts editable with no read-only message", () => {
    expect(planEditState("draft")).toEqual({
      readOnly: false,
      canEdit: true,
      message: null,
    });
  });

  it("locks applied plans and explains why", () => {
    const state = planEditState("active");
    expect(state.readOnly).toBe(true);
    expect(state.canEdit).toBe(false);
    expect(state.message).toBe(PLAN_READ_ONLY_MESSAGES.active);
    expect(state.message).toContain("اعمال شده");
  });

  it("locks archived plans with archived-specific copy", () => {
    const state = planEditState("archived");
    expect(state.readOnly).toBe(true);
    expect(state.canEdit).toBe(false);
    expect(state.message).toBe(PLAN_READ_ONLY_MESSAGES.archived);
    expect(state.message).toContain("بایگانی");
    expect(state.message).not.toBe(PLAN_READ_ONLY_MESSAGES.active);
  });

  it("never reports an editable non-draft status", () => {
    const statuses: StudyPlanStatus[] = ["active", "archived"];
    for (const status of statuses) {
      const state = planEditState(status);
      expect(state.canEdit).toBe(false);
      expect(state.readOnly).toBe(true);
    }
  });
});

describe("PLAN_STATUS_LABELS (#202)", () => {
  it("uses the issue's draft/applied/archived wording", () => {
    expect(PLAN_STATUS_LABELS).toEqual({
      draft: "پیش‌نویس",
      active: "اعمال‌شده",
      archived: "بایگانی",
    });
  });
});
