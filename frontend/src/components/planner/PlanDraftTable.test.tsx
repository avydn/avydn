import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PlanDraftTable } from "./PlanDraftTable";
import { PLAN_READ_ONLY_MESSAGES } from "@/lib/planner/edit-state";
import type { PlanItemInput } from "@/lib/planner/types";

const WEEK_START = "2026-12-13";

const ITEMS: PlanItemInput[] = [
  {
    id: "item-1",
    day: WEEK_START,
    subject: "math",
    title: "مرور معادله درجه دو",
    durationMinutes: 45,
  },
  {
    id: "item-2",
    day: WEEK_START,
    subject: "physics",
    title: "تمرین حرکت",
    durationMinutes: 30,
  },
];

function render(overrides: Partial<Parameters<typeof PlanDraftTable>[0]> = {}) {
  return renderToStaticMarkup(
    <PlanDraftTable
      items={ITEMS}
      weekStart={WEEK_START}
      dailyMinutes={120}
      onChange={vi.fn()}
      {...overrides}
    />,
  );
}

function controls(html: string): string[] {
  return html.match(/<(?:input|select)[^>]*>/g) ?? [];
}

describe("PlanDraftTable editable draft (#202)", () => {
  it("keeps every field enabled and offers add/remove actions", () => {
    const html = render();

    expect(controls(html)).toHaveLength(ITEMS.length * 3);
    for (const control of controls(html)) {
      expect(control).not.toContain('disabled=""');
    }
    expect(html).toContain("افزودن آیتم");
    expect(html).toContain('aria-label="حذف آیتم"');
    expect(html).not.toContain(PLAN_READ_ONLY_MESSAGES.active);
  });
});

describe("PlanDraftTable read-only applied/archived plan (#202)", () => {
  it("disables every field and hides add/remove actions", () => {
    const html = render({
      readOnly: true,
      readOnlyMessage: PLAN_READ_ONLY_MESSAGES.active,
    });

    expect(controls(html)).toHaveLength(ITEMS.length * 3);
    for (const control of controls(html)) {
      expect(control).toContain('disabled=""');
    }
    expect(html).not.toContain("افزودن آیتم");
    expect(html).not.toContain('aria-label="حذف آیتم"');
  });

  it("shows the status-specific explanation while keeping the items visible", () => {
    const html = render({
      readOnly: true,
      readOnlyMessage: PLAN_READ_ONLY_MESSAGES.archived,
    });

    expect(html).toContain(PLAN_READ_ONLY_MESSAGES.archived);
    expect(html).not.toContain(PLAN_READ_ONLY_MESSAGES.active);
    for (const item of ITEMS) expect(html).toContain(item.title);
  });

  it("hides the only add path even when the plan has no items", () => {
    const html = render({
      items: [],
      readOnly: true,
      readOnlyMessage: PLAN_READ_ONLY_MESSAGES.active,
    });

    expect(html).not.toContain("افزودن آیتم");
  });
});
