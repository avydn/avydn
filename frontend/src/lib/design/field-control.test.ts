import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const globalsCss = readFileSync(
  fileURLToPath(new URL("../../app/globals.css", import.meta.url)),
  "utf8",
);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cssRule(selector: string): string {
  const match = globalsCss.match(
    new RegExp(`(?:^|\\n)${escapeRegExp(selector)} \\{([^}]*)\\}`),
  );
  if (!match) throw new Error(`missing ${selector} rule in globals.css`);
  return match[1];
}

describe("select.field-control padding", () => {
  const base = cssRule(".field-control");
  const select = cssRule("select.field-control");
  const rtl = cssRule('[dir="rtl"] select.field-control');

  it("leaves the text side at the shared field padding", () => {
    expect(base).toMatch(/padding-inline:\s*0\.875rem;/);
  });

  it("reserves the arrow gutter on the inline-end side", () => {
    expect(select).toMatch(/padding-inline-end:\s*2\.25rem;/);
  });

  it("does not override padding in RTL so logical properties mirror", () => {
    // In RTL, inline-start is the right edge. Any padding override here would
    // move the 36px arrow gutter away from the left-drawn arrow (#208).
    expect(rtl).not.toMatch(/padding-inline(?:-start|-end)?\s*:/);
    expect(rtl).not.toMatch(/\bpadding(?:-block(?:-start|-end)?)?\s*:/);
  });

  it("still mirrors the arrow background position in RTL", () => {
    expect(rtl).toMatch(/background-position:/);
    expect(rtl).toMatch(/calc\(0% \+ 0\.85rem\)/);
    expect(rtl).toMatch(/calc\(0% \+ 1\.15rem\)/);
  });
});
