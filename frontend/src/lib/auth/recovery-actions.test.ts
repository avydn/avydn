import { describe, expect, it } from "vitest";
import { recoveryActions } from "./recovery-actions";

describe("recoveryActions (#211)", () => {
  it("keeps a guest on public pages", () => {
    expect(recoveryActions(false)).toEqual([
      { href: "/", label: "بازگشت به صفحهٔ اصلی", tone: "primary" },
      { href: "/login", label: "ورود به حساب", tone: "secondary" },
    ]);
  });

  it("offers the dashboard once authenticated", () => {
    expect(recoveryActions(true)).toEqual([
      { href: "/", label: "بازگشت به صفحهٔ اصلی", tone: "primary" },
      { href: "/home", label: "بازگشت به داشبورد", tone: "secondary" },
    ]);
  });

  it("never links a guest to an AuthGuard-protected route", () => {
    const guestHrefs = recoveryActions(false).map((action) => action.href);
    expect(guestHrefs).not.toContain("/home");
    expect(guestHrefs).not.toContain("/exams");
  });
});
