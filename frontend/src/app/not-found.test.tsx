import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import NotFound, { metadata } from "./not-found";

describe("root not-found (#43)", () => {
  it("renders Persian copy with home and exams exits", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("این صفحه پیدا نشد");
    expect(html).toContain('href="/home"');
    expect(html).toContain('href="/exams"');
  });

  it("sets the Persian page title", () => {
    expect(metadata.title).toBe("پیدا نشد | Novis");
  });
});
