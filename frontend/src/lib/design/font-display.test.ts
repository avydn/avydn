import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const globalsCss = readFileSync(
  fileURLToPath(new URL("../../app/globals.css", import.meta.url)),
  "utf8",
);
const srcRoot = fileURLToPath(new URL("../..", import.meta.url));

function cssRule(selector: string): string {
  const start = globalsCss.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`missing ${selector} rule in globals.css`);
  const end = globalsCss.indexOf("}", start);
  return globalsCss.slice(start, end);
}

function fontStack(rule: string): string[] {
  const match = rule.match(/font-family:\s*([^;]+);/);
  if (!match) throw new Error("rule has no font-family");
  return match[1].split(",").map((font) => font.trim());
}

/** Printable ASCII, i.e. what the Latin-only Syne subset can actually render. */
const LATIN_GLYPH = /^[\x20-\x7E]$/;

/**
 * Models CSS font fallback for one character: the first family in the stack
 * that has a glyph for it wins. Syne ships the Latin subset only, so it is
 * skipped for anything outside ASCII; every other family is assumed to cover
 * Arabic-script digits.
 */
function firstFontRendering(stack: string[], char: string): string {
  for (const font of stack) {
    if (font === "var(--font-syne)" && !LATIN_GLYPH.test(char)) continue;
    return font;
  }
  throw new Error(`no font in stack renders ${char}`);
}

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

describe(".font-display font stack", () => {
  const stack = fontStack(cssRule(".font-display"));

  it("keeps Syne first so the Latin brand is unchanged", () => {
    expect(stack[0]).toBe("var(--font-syne)");
  });

  it("falls back to Vazirmatn for Persian digits instead of Syne", () => {
    expect(stack).toContain("var(--font-vazirmatn)");
    for (const digit of PERSIAN_DIGITS) {
      expect(firstFontRendering(stack, digit)).toBe("var(--font-vazirmatn)");
    }
  });

  it("resolves to the full safe stack, Syne first", () => {
    expect(stack).toEqual([
      "var(--font-syne)",
      "var(--font-vazirmatn)",
      "system-ui",
      "sans-serif",
    ]);
  });
});

describe("Syne font-family declarations", () => {
  it("always list Vazirmatn after Syne", () => {
    const stacks = [...globalsCss.matchAll(/font-family:\s*([^;]+);/g)]
      .map((match) => match[1])
      .filter((value) => value.includes("var(--font-syne)"));
    expect(stacks.length).toBeGreaterThan(0);
    for (const value of stacks) {
      expect(value.indexOf("var(--font-vazirmatn)")).toBeGreaterThan(
        value.indexOf("var(--font-syne)"),
      );
    }
  });
});

describe("font-display usage", () => {
  // Brand/heading surfaces only. Numeric or Persian copy uses
  // `font-sans tabular-nums` (see AnimatedNumber in dashboard/ui.tsx).
  // Allowlist granularity is file-level once a real class usage is found:
  // comments and other prose mentions never count.
  const allowed = new Set([
    "components/app/AppHeader.tsx",
    "components/app/AppShell.tsx",
    "components/auth/AuthShell.tsx",
    "components/landing/Footer.tsx",
    "components/landing/Header.tsx",
    "components/landing/Hero.tsx",
  ]);

  function* sourceFiles(dir: string): Generator<string> {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        yield* sourceFiles(full);
      } else if (
        /\.(ts|tsx)$/.test(entry.name) &&
        !/\.test\.(ts|tsx)$/.test(entry.name)
      ) {
        yield full;
      }
    }
  }

  /**
   * `font-display` inside a className string, e.g. `className="font-display
   * text-xl"` or `className={cn("font-display", tone)}`. A prose mention in a
   * comment does not match.
   */
  const DISPLAY_CLASS_USAGE =
    /className=(?:[^"'`]*)(?:"[^"]*\bfont-display\b[^"]*"|'[^']*\bfont-display\b[^']*'|`[^`]*\bfont-display\b[^`]*`)/;

  function displayClassLines(source: string): number[] {
    return source
      .split("\n")
      .flatMap((line, index) => (DISPLAY_CLASS_USAGE.test(line) ? [index + 1] : []));
  }

  it("is limited to the Latin brand and heading surfaces", () => {
    const offenders = [...sourceFiles(srcRoot)]
      .filter((file) => displayClassLines(readFileSync(file, "utf8")).length > 0)
      .map((file) => relative(srcRoot, file))
      .sort();
    expect(offenders).toEqual([...allowed].sort());
  });
});
