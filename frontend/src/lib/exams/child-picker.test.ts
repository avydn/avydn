import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/profile", () => ({ fetchMyChildren: vi.fn() }));

import { fetchMyChildren } from "@/lib/api/profile";
import { AuthError, type User } from "@/lib/auth/types";
import { ExamError } from "./types";
import {
  childLoadErrorMessage,
  childOptionLabel,
  childPickerModel,
  loadChildren,
} from "./child-picker";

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

describe("loadChildren (#253)", () => {
  it("reports an error and still resolves when fetchMyChildren rejects", async () => {
    vi.mocked(fetchMyChildren).mockRejectedValueOnce(new Error("network down"));
    const onChildren = vi.fn();
    const onError = vi.fn();

    // Resolving (instead of rejecting) is what prevents the unhandled rejection.
    await expect(
      loadChildren(fetchMyChildren, { onChildren, onError }),
    ).resolves.toBeUndefined();

    expect(onChildren).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.",
    );
  });

  it("passes the loaded children on success", async () => {
    vi.mocked(fetchMyChildren).mockResolvedValueOnce([sara, ali]);
    const onChildren = vi.fn();

    await loadChildren(fetchMyChildren, {
      onChildren,
      onError: vi.fn(),
    });

    expect(onChildren).toHaveBeenCalledWith([sara, ali]);
  });

  it("drops the result once the caller is cancelled", async () => {
    vi.mocked(fetchMyChildren).mockRejectedValueOnce(new Error("late"));
    const onChildren = vi.fn();
    const onError = vi.fn();

    await loadChildren(fetchMyChildren, {
      onChildren,
      onError,
      isCancelled: () => true,
    });

    expect(onChildren).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("keeps the API message for AuthError and ExamError", () => {
    expect(
      childLoadErrorMessage(new AuthError("UNAUTHORIZED", "دسترسی ندارید.")),
    ).toBe("دسترسی ندارید.");
    expect(childLoadErrorMessage(new ExamError("NOT_FOUND", "آزمون یافت نشد."))).toBe(
      "آزمون یافت نشد.",
    );
    expect(childLoadErrorMessage(new Error("boom"))).toBe(
      "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.",
    );
  });
});
