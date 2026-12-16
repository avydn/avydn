import { describe, expect, it } from "vitest";
import {
  forgotPasswordFieldErrors,
  hasFieldErrors,
  loginFieldErrors,
  profileFieldErrors,
  registerFieldErrors,
  resetPasswordFieldErrors,
  taskFieldErrors,
} from "./validation";

describe("hasFieldErrors", () => {
  it("is false when no field carries a message", () => {
    expect(hasFieldErrors({})).toBe(false);
    expect(hasFieldErrors({ email: undefined, password: undefined })).toBe(false);
  });

  it("is true as soon as one field carries a message", () => {
    expect(hasFieldErrors({ email: "ایمیل را وارد کنید." })).toBe(true);
  });
});

describe("loginFieldErrors", () => {
  it("marks both fields on an empty submit", () => {
    expect(loginFieldErrors({ email: "", password: "" })).toEqual({
      email: "ایمیل را وارد کنید.",
      password: "رمز عبور را وارد کنید.",
    });
  });

  it("treats a whitespace-only email as missing", () => {
    const errors = loginFieldErrors({ email: "   ", password: "secret" });
    expect(errors.email).toBe("ایمیل را وارد کنید.");
    expect(errors.password).toBeUndefined();
  });

  it("passes the submit guard once both fields are filled", () => {
    expect(hasFieldErrors(loginFieldErrors({ email: "a@b.c", password: "x" }))).toBe(
      false,
    );
  });
});

describe("registerFieldErrors", () => {
  it("marks every empty field", () => {
    expect(registerFieldErrors({ fullName: "", email: "", password: "" })).toEqual({
      fullName: "نام و نام خانوادگی را وارد کنید.",
      email: "ایمیل را وارد کنید.",
      password: "رمز عبور را وارد کنید.",
    });
  });

  it("rejects a password shorter than 8 characters", () => {
    const errors = registerFieldErrors({
      fullName: "آوا محمدی",
      email: "a@b.c",
      password: "short",
    });
    expect(errors.password).toBe("رمز عبور باید حداقل ۸ کاراکتر باشد.");
    expect(hasFieldErrors(errors)).toBe(true);
  });

  it("passes the submit guard for a valid form", () => {
    expect(
      hasFieldErrors(
        registerFieldErrors({ fullName: "آوا محمدی", email: "a@b.c", password: "12345678" }),
      ),
    ).toBe(false);
  });
});

describe("forgotPasswordFieldErrors", () => {
  it("requires the email", () => {
    expect(forgotPasswordFieldErrors({ email: "" }).email).toBe("ایمیل را وارد کنید.");
  });

  it("passes the submit guard with an email", () => {
    expect(hasFieldErrors(forgotPasswordFieldErrors({ email: "a@b.c" }))).toBe(false);
  });
});

describe("resetPasswordFieldErrors", () => {
  it("marks both fields on an empty submit", () => {
    expect(resetPasswordFieldErrors({ password: "", confirm: "" })).toEqual({
      password: "رمز جدید را وارد کنید.",
      confirm: "تکرار رمز را وارد کنید.",
    });
  });

  it("rejects a short password", () => {
    expect(
      resetPasswordFieldErrors({ password: "short", confirm: "short" }).password,
    ).toBe("رمز جدید باید حداقل ۸ کاراکتر باشد.");
  });

  it("rejects a mismatching confirmation", () => {
    expect(
      resetPasswordFieldErrors({ password: "12345678", confirm: "87654321" }).confirm,
    ).toBe("تکرار رمز با رمز جدید یکی نیست.");
  });

  it("passes the submit guard for matching valid values", () => {
    expect(
      hasFieldErrors(resetPasswordFieldErrors({ password: "12345678", confirm: "12345678" })),
    ).toBe(false);
  });
});

describe("taskFieldErrors", () => {
  it("marks title and subject on an empty submit", () => {
    expect(taskFieldErrors({ title: "  ", subject: "" })).toEqual({
      title: "عنوان تسک را وارد کنید.",
      subject: "درس مرتبط را انتخاب کنید.",
    });
  });

  it("passes the submit guard with a title and subject", () => {
    expect(hasFieldErrors(taskFieldErrors({ title: "مرور", subject: "math" }))).toBe(
      false,
    );
  });
});

describe("profileFieldErrors", () => {
  const base = {
    fullName: "آوا محمدی",
    isStudent: false,
    isParent: false,
    completed: false,
    childInviteCode: "",
  };

  it("requires the full name", () => {
    expect(profileFieldErrors({ ...base, fullName: " " }).fullName).toBe(
      "نام و نام خانوادگی را وارد کنید.",
    );
  });

  it("requires a grade for students", () => {
    expect(profileFieldErrors({ ...base, isStudent: true }).grade).toBe(
      "پایه تحصیلی را انتخاب کنید.",
    );
  });

  it("requires a track for upper-secondary students", () => {
    const errors = profileFieldErrors({ ...base, isStudent: true, grade: 10 });
    expect(errors.track).toBe("رشته تحصیلی را انتخاب کنید.");
  });

  it("accepts an upper-secondary student with a track", () => {
    const errors = profileFieldErrors({
      ...base,
      isStudent: true,
      grade: 10,
      track: "math-physics",
    });
    expect(errors.track).toBeUndefined();
  });

  // Regression: a parent whose child is already linked can save name/phone
  // with an empty invite input (the API never returns the code, and the
  // backend accepts an empty code when hasLinkedChild).
  it("does not require the invite code once a child is linked", () => {
    const errors = profileFieldErrors({
      ...base,
      isParent: true,
      completed: true,
      childInviteCode: "",
    });
    expect(errors.childInviteCode).toBeUndefined();
    expect(hasFieldErrors(errors)).toBe(false);
  });

  it("requires the invite code while no child is linked yet", () => {
    const errors = profileFieldErrors({
      ...base,
      isParent: true,
      completed: false,
      childInviteCode: "",
    });
    expect(errors.childInviteCode).toBe("کد دعوت فرزند را وارد کنید.");
    expect(hasFieldErrors(errors)).toBe(true);
  });

  it("ignores the invite code for non-parent roles", () => {
    expect(
      profileFieldErrors({ ...base, completed: true, childInviteCode: "" })
        .childInviteCode,
    ).toBeUndefined();
  });
});
