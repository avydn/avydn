import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { openingTags, touchTargetViolations } from "./touch-targets";

// Deviation from the issue wording (#189): the node test environment has no DOM
// renderer, so instead of measuring targets at 375/1440 and driving a keyboard
// interaction we statically scan every JSX opening tag (including icon-only
// buttons, pinned below) for sub-44px sizing and verify the native controls are
// wrapped in a 44px label. A real browser/a11y test belongs to e2e, not Vitest.

const SRC = fileURLToPath(new URL("../../", import.meta.url));

function collectTsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return collectTsxFiles(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

function read(relative: string): string {
  return readFileSync(`${SRC}/${relative}`, "utf8");
}

function shortPath(file: string): string {
  return file.replace(/\/+/g, "/").replace(/^.*\/frontend\//, "frontend/");
}

function attrOf(source: string, tagName: string, marker: string): string {
  const tag = openingTags(source).find(
    (candidate) => candidate.name === tagName && candidate.attrs.includes(marker),
  );
  expect(tag, `missing <${tagName}> with ${marker}`).toBeDefined();
  return tag!.attrs;
}

describe("touch target scan (#189)", () => {
  it("flags small interactive tags but not decorative tiles", () => {
    const fixture = `
      <button className="min-h-10 min-w-10">x</button>
      <span className="h-10 w-10" />
      <Link href="/x" className="h-10">x</Link>
      <div className="h-10 w-10 animate-spin" role="status" />
    `;
    expect(touchTargetViolations(fixture).map((tag) => tag.name)).toEqual([
      "button",
      "Link",
    ]);
  });

  it("keeps every interactive element at 44px or taller in frontend/src", () => {
    const offenders = collectTsxFiles(SRC).flatMap((file) =>
      touchTargetViolations(readFileSync(file, "utf8")).map(
        (tag) => `${shortPath(file)}:${tag.line} <${tag.name}>`,
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("wraps the today-task checkbox in a 44px target with a 16px icon", () => {
    const source = read("components/tasks/TodayTasksCard.tsx");
    const toggle = attrOf(source, "button", "تغییر وضعیت");
    expect(toggle).toContain("min-h-11");
    expect(toggle).toContain("min-w-11");
    expect(attrOf(source, "Check", "")).toContain("h-4 w-4");
  });

  it("keeps the image-remove button 44px with a 16px icon", () => {
    const source = read("components/chat/ChatComposer.tsx");
    const remove = attrOf(source, "button", "حذف عکس");
    expect(remove).toContain("h-11");
    expect(remove).toContain("w-11");
    expect(attrOf(source, "X", "")).toContain("h-4 w-4");
  });

  it("gives every icon-only button a 44px target (keyboard path)", () => {
    // >=44px: h/min-h 11+ (11 == 44px), or a full-bleed backdrop overlay.
    const tall = /(?<![\w-])(?:min-)?h-(?:1[1-9]|[2-9]\d|\d{3,})(?![\w.-])/;
    const covers = /(?<![\w-])inset-0(?![\w.-])/;
    const offenders = collectTsxFiles(SRC).flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return openingTags(source)
        .filter((tag) => {
          if (tag.name.split(".").pop() !== "button") return false;
          if (!/aria-label\s*=/.test(tag.attrs)) return false;
          const self = tall.test(tag.attrs) || covers.test(tag.attrs);
          return !self && !tag.ancestors.some((a) => tall.test(a.attrs));
        })
        .map((tag) => `${shortPath(file)}:${tag.line}`);
    });
    expect(offenders).toEqual([]);
  });

  it("keeps 8px between the two drawer reorder buttons", () => {
    const source = read("components/desktop/CustomizeDrawer.tsx");
    const row = source.split("draft.map((widget, index)")[1]?.split("</li>")[0] ?? "";
    expect(row).toContain("gap-2");
    expect(row.match(/min-h-11 min-w-11/g)).toHaveLength(2);
  });
});
