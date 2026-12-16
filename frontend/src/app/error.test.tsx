import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

describe("root error boundary (#43)", () => {
  it("renders Persian copy with a retry action and a home link", () => {
    const html = renderToStaticMarkup(
      <ErrorPage error={new Error("secret server detail")} retry={vi.fn()} />,
    );

    expect(html).toContain("مشکلی پیش آمد");
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('href="/home"');
  });

  it("never renders the raw error message", () => {
    const html = renderToStaticMarkup(
      <ErrorPage error={new Error("secret server detail")} retry={vi.fn()} />,
    );

    expect(html).not.toContain("secret server detail");
  });
});
