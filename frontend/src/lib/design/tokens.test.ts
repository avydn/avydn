import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

const globalsCss = readFileSync(
  fileURLToPath(new URL("../../app/globals.css", import.meta.url)),
  "utf8",
);

function themeBlock(selector: string): string {
  const start = globalsCss.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`missing ${selector} block in globals.css`);
  const end = globalsCss.indexOf("}", start);
  return globalsCss.slice(start, end);
}

function token(block: string, name: string): string {
  const match = block.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`missing --color-${name} in theme block`);
  return match[1].trim();
}

const themes = [
  ["light", ":root"],
  ["dark", ".dark"],
] as const;

describe.each(themes)("theme tokens (%s)", (theme, selector) => {
  const block = themeBlock(selector);

  it(`defines the success token trio in the ${theme} theme`, () => {
    expect(token(block, "success")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(token(block, "success-deep")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(token(block, "success-soft")).not.toBe("");
  });

  it(`keeps success status text at WCAG AA (4.5:1) on the surface in the ${theme} theme`, () => {
    expect(
      contrastRatio(token(block, "success"), token(block, "surface")),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it(`keeps the active question chip at WCAG AA (4.5:1) in the ${theme} theme`, () => {
    expect(
      contrastRatio(token(block, "on-primary"), token(block, "primary-deep")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
