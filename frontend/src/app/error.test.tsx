import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  status: "unauthenticated" as "loading" | "authenticated" | "unauthenticated",
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ status: authState.status }),
}));

import ErrorPage from "./error";

describe("root error boundary (#43)", () => {
  it("renders Persian copy with a retry action and a public home link", () => {
    authState.status = "unauthenticated";
    const html = renderToStaticMarkup(
      <ErrorPage error={new Error("secret server detail")} retry={vi.fn()} />,
    );

    expect(html).toContain("مشکلی پیش آمد");
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('href="/"');
    expect(html).toContain("بازگشت به صفحهٔ اصلی");
  });

  it("never renders the raw error message", () => {
    const html = renderToStaticMarkup(
      <ErrorPage error={new Error("secret server detail")} retry={vi.fn()} />,
    );

    expect(html).not.toContain("secret server detail");
  });
});

describe("root error boundary actions (#211)", () => {
  it("gives a guest only public links plus the login action", () => {
    authState.status = "unauthenticated";
    const html = renderToStaticMarkup(<ErrorPage error={new Error("boom")} retry={vi.fn()} />);

    expect(html).toContain('href="/login"');
    expect(html).toContain("ورود به حساب");
    expect(html).not.toContain('href="/home"');
  });

  it("offers the dashboard to an authenticated user", () => {
    authState.status = "authenticated";
    const html = renderToStaticMarkup(<ErrorPage error={new Error("boom")} retry={vi.fn()} />);

    expect(html).toContain('href="/"');
    expect(html).toContain('href="/home"');
    expect(html).toContain("بازگشت به داشبورد");
    expect(html).not.toContain('href="/login"');
  });
});
