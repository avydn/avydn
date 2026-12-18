/**
 * WCAG 2.x contrast helpers for the design tokens in `globals.css`.
 * Kept dependency-free so both the theme tests and future tooling can use it.
 */

export type Rgb = readonly [number, number, number];

export interface ThemeTokens {
  light: Record<string, string>;
  dark: Record<string, string>;
}

/** Parses `#rgb` or `#rrggbb`; returns null for anything else (e.g. rgba()). */
export function parseHexColor(value: string): Rgb | null {
  const match = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((char) => char + char)
          .join("")
      : match[1];
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as unknown as Rgb;
}

/** WCAG relative luminance of an sRGB color. */
export function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio (1–21) between two hex colors. */
export function contrastRatio(foreground: string, background: string): number {
  const fg = parseHexColor(foreground);
  const bg = parseHexColor(background);
  if (!fg || !bg) {
    throw new Error(`contrastRatio needs hex colors, got ${foreground} / ${background}`);
  }
  const [lighter, darker] = [relativeLuminance(fg), relativeLuminance(bg)].sort(
    (a, b) => b - a,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

function themeBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`missing ${selector} block`);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

function colorTokens(block: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const match of block.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

/** Extracts the `--color-*` tokens of the `:root` (light) and `.dark` themes. */
export function parseThemeTokens(css: string): ThemeTokens {
  return {
    light: colorTokens(themeBlock(css, ":root")),
    dark: colorTokens(themeBlock(css, ".dark")),
  };
}
