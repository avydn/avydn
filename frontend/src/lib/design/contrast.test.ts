import { readFileSync } from "node:fs";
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
