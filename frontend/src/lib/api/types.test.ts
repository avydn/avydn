import { describe, expect, it } from "vitest";
import { mapChildToUser, type ApiChildSummary } from "./types";

function childSummary(verifiedAt: string | null): ApiChildSummary {
  return {
    linkId: "33333333-3333-3333-3333-333333333333",
    id: "11111111-1111-1111-1111-111111111111",
    fullName: "آوا محمدی",
    email: "student@novis.app",
    grade: 9,
    track: null,
    subjects: ["math"],
    inviteCode: "NOVIS-9A2K4B8C",
    relation: "parent",
    verifiedAt,
    linkedAt: "2026-12-01T10:00:00.000Z",
  };
}

describe("mapChildToUser (#23)", () => {
  it("marks an approved link as verified", () => {
    const user = mapChildToUser(childSummary("2026-12-02T10:00:00.000Z"));
    expect(user.profile.linkVerified).toBe(true);
  });

  it("marks a pending link (verifiedAt=null) as not verified", () => {
    const user = mapChildToUser(childSummary(null));
    expect(user.profile.linkVerified).toBe(false);
  });

  it("does not surface a pending child's email or invite code (review fix)", () => {
    const pending = childSummary(null);
    pending.email = null;
    pending.inviteCode = null;
    const user = mapChildToUser(pending);
    expect(user.email).toBe("");
    expect(user.profile.inviteCode).toBeUndefined();
    expect(user.profile.linkVerified).toBe(false);
  });
});
