import { describe, expect, it } from "vitest";
import { deriveFieldAria, mergeDescribedBy } from "./form-field";

describe("mergeDescribedBy", () => {
  it("returns undefined when there is nothing to describe", () => {
    expect(mergeDescribedBy()).toBeUndefined();
    expect(mergeDescribedBy(undefined, null, "")).toBeUndefined();
  });

  it("joins ids and keeps the existing order", () => {
    expect(mergeDescribedBy("first", "second")).toBe("first second");
  });

  it("splits multi-id values and de-duplicates", () => {
    expect(mergeDescribedBy("a b", "b", "c")).toBe("a b c");
  });
});

describe("deriveFieldAria (Field wiring, #40)", () => {
  it("adds nothing when there is neither hint nor error", () => {
    expect(deriveFieldAria("f1")).toEqual({
      hintId: undefined,
      errorId: undefined,
      controlProps: {},
    });
  });

  it("describes the control by the hint id", () => {
    expect(deriveFieldAria("f1", { hint: "حداقل ۸ کاراکتر" })).toEqual({
      hintId: "f1-hint",
      errorId: undefined,
      controlProps: { "aria-describedby": "f1-hint" },
    });
  });

  it("marks the control invalid and describes it by the error id", () => {
    expect(deriveFieldAria("f1", { error: "ایمیل را وارد کنید." })).toEqual({
      hintId: undefined,
      errorId: "f1-error",
      controlProps: {
        "aria-invalid": true,
        "aria-describedby": "f1-error",
      },
    });
  });

  it("drops the hint id when an error replaces the hint", () => {
    const aria = deriveFieldAria("f1", {
      hint: "اختیاری",
      error: "الزامی است.",
      describedBy: "external-help f1-hint",
    });
    expect(aria.hintId).toBe("f1-hint");
    expect(aria.controlProps["aria-describedby"]).toBe("external-help f1-error");
  });

  it("keeps a pre-existing aria-describedby and appends the message id", () => {
    const aria = deriveFieldAria("f1", {
      error: "خطا",
      describedBy: "external-help",
    });
    expect(aria.controlProps["aria-describedby"]).toBe("external-help f1-error");
  });

  it("does not mark a control invalid when there is no error", () => {
    const aria = deriveFieldAria("f1", { hint: "راهنما" });
    expect(aria.controlProps).not.toHaveProperty("aria-invalid");
  });
});
