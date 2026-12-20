import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio, parseThemeTokens } from "./contrast";

const globalsCss = readFileSync(
  fileURLToPath(new URL("../../app/globals.css", import.meta.url)),
  "utf8",
);
const tokens = parseThemeTokens(globalsCss);

/** Text pairs rendered by the surfaces fixed in #188 (AA text needs 4.5:1). */
const TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["accent-ink", "surface"], // landing feature detail, parent/student deltas
  ["accent-ink", "background"], // text on the app canvas
  ["accent-ink", "soft"], // hover state of icon/text buttons
  ["night", "accent"], // unread badge / accent fills carrying text
  ["primary-deep", "surface"], // teal text on white cards
  ["primary-deep", "background"],
  ["primary-strong", "surface"], // selected chips, primary buttons
  ["primary-strong", "soft"],
  ["on-primary", "primary-strong"], // .btn-primary, chat bubble, chips
  ["on-primary", "primary-deep"],
  ["foreground", "surface"],
  ["muted-fg", "surface"],
  ["muted-fg", "background"],
  ["success", "surface"], // exam answered state + correct option (#210)
  ["success", "background"],
];

/** Non-text pairs (icons, focus ring) only need 3:1. */
const NON_TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["primary", "surface"],
  ["primary", "background"],
  ["primary", "soft"],
  ["ring", "surface"],
  ["on-primary", "primary"], // icon-only primary buttons
];

const themes = [
  ["light", tokens.light],
  ["dark", tokens.dark],
] as const;

function ratio(theme: Record<string, string>, foreground: string, background: string) {
  const fg = theme[foreground];
  const bg = theme[background];
  expect(fg, `missing --color-${foreground}`).toBeDefined();
  expect(bg, `missing --color-${background}`).toBeDefined();
  return contrastRatio(fg!, bg!);
}

describe.each(themes)("%s theme contrast (#188)", (themeName, theme) => {
  it.each(TEXT_PAIRS)("%s on %s meets WCAG AA text (4.5:1)", (fg, bg) => {
    expect(ratio(theme, fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NON_TEXT_PAIRS)("%s on %s meets WCAG AA non-text (3:1)", (fg, bg) => {
    expect(ratio(theme, fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

/**
 * Token-level pairs cannot catch a component that pairs a safe token with the
 * wrong background (e.g. teal text on a teal fill). This guard scans the
 * class strings of every `.tsx` file for the two solid pairings that are below
 * AA by construction:
 * - solid `bg-soft` + `text-primary-deep` (4.49:1 light) -> use `text-primary-strong`;
 * - solid `bg-primary` + any `text-primary*` -> use `text-on-primary`.
 * It is line/literal scoped on purpose: class strings composed across lines or
 * from separate literals are out of reach, but a plain revert is caught.
 */
function collectTsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return collectTsxFiles(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

const SOLID_SOFT = /\bbg-soft(?![\w/-])/;
const SOLID_PRIMARY = /\bbg-primary(?![\w/-])/;
const DEEP_TEXT = /\btext-primary-deep(?![\w-])/;
const PRIMARY_TEXT = /\btext-primary(?:-(?:deep|strong))?(?![\w-])/;

describe("component class usage (#188)", () => {
  const files = collectTsxFiles(fileURLToPath(new URL("../../", import.meta.url)));

  it("never pairs teal text with a solid teal fill", () => {
    const offenders: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          for (const match of line.matchAll(/"([^"]*)"|`([^`]*)`|'([^']*)'/g)) {
            const classes = match[1] ?? match[2] ?? match[3] ?? "";
            const tealOnTeal =
              (SOLID_SOFT.test(classes) && DEEP_TEXT.test(classes)) ||
              (SOLID_PRIMARY.test(classes) && PRIMARY_TEXT.test(classes));
            if (tealOnTeal) offenders.push(`${file.replace(/^.*\/frontend\//, "frontend/")}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});
