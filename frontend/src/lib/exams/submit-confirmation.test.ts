import { describe, expect, it } from "vitest";
import { submitConfirmationCopy } from "./submit-confirmation";

describe("submitConfirmationCopy", () => {
  it("still builds a confirmation when every question is answered", () => {
    const copy = submitConfirmationCopy(5, 0);
    expect(copy.answeredCount).toBe(5);
    expect(copy.unansweredCount).toBe(0);
    expect(copy.description).toContain("پاسخ‌داده: ۵، بی‌پاسخ: ۰");
  });

  it("summarizes answered and unanswered questions with Persian digits", () => {
    const copy = submitConfirmationCopy(12, 3);
    expect(copy.answeredCount).toBe(9);
    expect(copy.unansweredCount).toBe(3);
    expect(copy.description).toContain("پاسخ‌داده: ۹، بی‌پاسخ: ۳");
  });

  it("handles an attempt with no answers at all", () => {
    const copy = submitConfirmationCopy(4, 4);
    expect(copy.answeredCount).toBe(0);
    expect(copy.description).toContain("پاسخ‌داده: ۰، بی‌پاسخ: ۴");
  });

  it("clamps counts that fall outside the question range", () => {
    const copy = submitConfirmationCopy(3, 8);
    expect(copy.answeredCount).toBe(0);
    expect(copy.unansweredCount).toBe(3);
    expect(submitConfirmationCopy(3, -2).answeredCount).toBe(3);
  });

  it("keeps the irreversibility warning in the description", () => {
    expect(submitConfirmationCopy(1, 0).description).toContain(
      "امکان تغییر پاسخ‌ها وجود ندارد",
    );
  });
});
