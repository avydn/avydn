import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TaskForm } from "./TaskForm";
import type { User } from "@/lib/auth/types";
import type { Task } from "@/lib/tasks/types";

const user: User = {
  id: "student-1",
  email: "student@example.com",
  role: "student",
  emailVerified: true,
  profile: {
    fullName: "دانش‌آموز نمونه",
    subjects: ["math"],
    completed: true,
  },
  createdAt: "2026-01-01T00:00:00.000Z",
};

function makeTask(estimatedMinutes: number): Task {
  return {
    id: "task-1",
    studentId: "student-1",
    createdByUserId: null,
    title: "مرور فصل تابع",
    description: null,
    subject: "math",
    dueDate: "2026-12-21",
    estimatedMinutes,
    priority: "normal",
    status: "todo",
    kind: "study",
    completedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function render(initial: Task | null): string {
  return renderToStaticMarkup(
    <TaskForm
      user={user}
      initial={initial}
      submitting={false}
      error={null}
      onClose={vi.fn()}
      onSubmit={vi.fn()}
    />,
  );
}

// The duration select is the only one offering the 120-minute preset; the
// subject and Shamsi date selects never contain it.
function effortSelect(html: string): string {
  const selects = html.match(/<select[^>]*>[\s\S]*?<\/select>/g) ?? [];
  const effort = selects.find((select) => select.includes('value="120"'));
  if (!effort) throw new Error("duration select not found");
  return effort;
}

function optionValues(select: string): string[] {
  return [...select.matchAll(/<option[^>]*value="(\d+)"/g)].map(
    (match) => match[1],
  );
}

function selectedValue(select: string): string | undefined {
  const selected = (select.match(/<option[^>]*>/g) ?? []).find((option) =>
    option.includes("selected"),
  );
  return selected ? /value="(\d+)"/.exec(selected)?.[1] : undefined;
}

describe("TaskForm duration select (#255)", () => {
  it("shows a planner-created duration that is not a preset", () => {
    const select = effortSelect(render(makeTask(20)));

    expect(optionValues(select)).toEqual([
      "15",
      "20",
      "25",
      "30",
      "45",
      "60",
      "90",
      "120",
    ]);
    expect(selectedValue(select)).toBe("20");
  });

  it("keeps the duration selected when the field is saved untouched", () => {
    // The select is controlled by the same state submitted on save, so a
    // selected option of 20 means submitting without touching it sends 20.
    const select = effortSelect(render(makeTask(20)));

    expect(selectedValue(select)).toBe("20");
    expect(optionValues(select).filter((value) => value === "20")).toHaveLength(
      1,
    );
  });

  it("leaves the preset list unchanged for a standard task", () => {
    const select = effortSelect(render(makeTask(30)));

    expect(optionValues(select)).toEqual([
      "15",
      "25",
      "30",
      "45",
      "60",
      "90",
      "120",
    ]);
    expect(selectedValue(select)).toBe("30");
  });

  it("keeps an out-of-range duration visible at either end", () => {
    const low = effortSelect(render(makeTask(5)));
    expect(optionValues(low)[0]).toBe("5");
    expect(selectedValue(low)).toBe("5");

    const high = effortSelect(render(makeTask(480)));
    expect(optionValues(high).at(-1)).toBe("480");
    expect(selectedValue(high)).toBe("480");
  });

  it("defaults a new task to 30 minutes", () => {
    expect(selectedValue(effortSelect(render(null)))).toBe("30");
  });
});
