import { describe, expect, it } from "vitest";
import type { User } from "@/lib/auth/types";
import { childOptionLabel, childPickerModel } from "./child-picker";

function makeChild(id: string, fullName: string, email: string): User {
  return {
    id,
    email,
    role: "student",
    emailVerified: true,
    profile: { fullName, subjects: [], completed: true },
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

const sara = makeChild("5f0c2a7e-1111-4a1b-8c2d-000000000001", "سارا محمدی", "sara@example.com");
const ali = makeChild("5f0c2a7e-2222-4a1b-8c2d-000000000002", "علی محمدی", "ali@example.com");

describe("childOptionLabel (#197)", () => {
  it("uses the profile full name when it exists", () => {
    expect(childOptionLabel(sara)).toBe("سارا محمدی");
  });

  it("falls back to the email when the profile name is missing", () => {
    const unnamed = makeChild("5f0c2a7e-3333-4a1b-8c2d-000000000003", "", "student@example.com");
    expect(childOptionLabel(unnamed)).toBe("student@example.com");
  });

  it("never returns the raw id", () => {
    const unnamed = makeChild(ali.id, "", ali.email);
    expect(childOptionLabel(unnamed)).not.toBe(ali.id);
    expect(childOptionLabel(sara)).not.toBe(sara.id);
  });
});

describe("childPickerModel (#197)", () => {
  it("labels two children by name and keeps their ids as values", () => {
    const model = childPickerModel([sara, ali]);

    expect(model.isEmpty).toBe(false);
    expect(model.options).toEqual([
      { value: sara.id, label: "سارا محمدی" },
      { value: ali.id, label: "علی محمدی" },
    ]);
  });

  it("falls back to the email for a child without a name", () => {
    const unnamed = makeChild("5f0c2a7e-3333-4a1b-8c2d-000000000003", "", "student@example.com");
    const model = childPickerModel([sara, unnamed]);

    expect(model.options.map((option) => option.label)).toEqual([
      "سارا محمدی",
      "student@example.com",
    ]);
  });

  it("reports the empty state and no options when no child is linked", () => {
    const model = childPickerModel([]);

    expect(model.isEmpty).toBe(true);
    expect(model.options).toEqual([]);
  });
});
