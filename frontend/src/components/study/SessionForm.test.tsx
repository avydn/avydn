import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SessionForm } from "./SessionForm";
import type { User } from "@/lib/auth/types";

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

const baseProps = {
  user,
  tasks: [],
  submitting: false,
  error: null,
  onClose: vi.fn(),
  onSubmit: vi.fn(),
};

// The node test environment has no DOM to focus in, so the dialog contract is
// asserted on the markup: the hook's focus/scroll behavior comes from the
// shared useFocusTrap primitive (covered in lib/a11y/focus-trap.test.ts), while
// this test pins the semantics SessionForm adds on top of it (#200).
describe("SessionForm dialog semantics (#200)", () => {
  it("renders the form as a labelled modal dialog", () => {
    const html = renderToStaticMarkup(<SessionForm {...baseProps} />);

    const formTag = /<form[^>]*>/.exec(html)?.[0] ?? "";
    expect(formTag).toContain('role="dialog"');
    expect(formTag).toContain('aria-modal="true"');
    expect(formTag).toContain('tabindex="-1"');

    const titleId = /<h2 id="([^"]+)"/.exec(html)?.[1];
    expect(titleId).toBeTruthy();
    expect(formTag).toContain(`aria-labelledby="${titleId}"`);
    expect(html).toContain("ثبت جلسه مطالعه");
  });

  it("keeps the backdrop out of the tab order so focus starts in the form", () => {
    const html = renderToStaticMarkup(<SessionForm {...baseProps} />);

    const buttons = html.match(/<button[^>]*>/g) ?? [];
    const backdrop = buttons.find((button) =>
      button.includes('aria-label="بستن"'),
    );
    expect(backdrop).toBeTruthy();
    expect(backdrop).toContain('tabindex="-1"');
  });

  it("labels the edit variant by its own title", () => {
    const html = renderToStaticMarkup(
      <SessionForm
        {...baseProps}
        initial={{
          id: "session-1",
          studentId: "student-1",
          subject: "math",
          topic: null,
          taskId: null,
          startedAt: "2026-01-01T08:00:00.000Z",
          endedAt: null,
          durationMinutes: 30,
          focusScore: null,
          source: "manual",
          note: null,
          createdAt: "2026-01-01T08:30:00.000Z",
        }}
      />,
    );

    expect(html).toContain("ویرایش جلسه");
    const titleId = /<h2 id="([^"]+)"/.exec(html)?.[1];
    expect(titleId).toBeTruthy();
    expect(html).toContain(`aria-labelledby="${titleId}"`);
  });
});
