import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// A literal backslash + "u200c" in JSX text or a quoted attribute is rendered
// verbatim (JSX does not interpret JavaScript escapes there), so users see
// "\u200c" instead of a half-space. Use the real U+200C character instead.
const ZWNJ_ESCAPE = "\\u200c";

const srcRoot = fileURLToPath(new URL("../", import.meta.url));

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(fullPath);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [fullPath] : [];
  });
}

describe("ZWNJ in .tsx sources", () => {
  it("uses the real U+200C character instead of its escape sequence", () => {
    const offenders = tsxFiles(srcRoot).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) =>
          line.includes(ZWNJ_ESCAPE)
            ? [`${file.slice(srcRoot.length)}:${index + 1}`]
            : [],
        ),
    );

    expect(offenders).toEqual([]);
  });
});
