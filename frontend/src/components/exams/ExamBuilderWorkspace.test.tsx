import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}));

import type { User } from "@/lib/auth/types";
import { ChildrenField } from "./ExamBuilderWorkspace";

function makeChild(id: string, fullName: string, email: string): User {
  return {
    id,
    email,
    role: "student",
    emailVerified: true,
    profile: { fullName, subjects: [], completed: true },
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

type ChildrenFieldProps = Parameters<typeof ChildrenField>[0];

// No DOM in the node test environment, so this asserts what SSR can prove:
// the children load error is announced and tied to the selector (#253).
function render(props: Partial<ChildrenFieldProps> = {}) {
  return renderToStaticMarkup(
    <ChildrenField
      childOptions={[]}
      studentId=""
      onStudentChange={vi.fn()}
      error={null}
      onRetry={vi.fn()}
      {...props}
    />,
  );
}

const LOAD_ERROR = "بارگذاری فرزندان ناموفق بود. دوباره تلاش کنید.";

describe("ChildrenField (#253)", () => {
  it("shows the load error next to the selector with a retry", () => {
    const html = render({ error: LOAD_ERROR });

    expect(html).toContain(LOAD_ERROR);
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>تلاش دوباره<\/button>/);
  });

  it("wires the error to the select for assistive tech", () => {
    const html = render({ error: LOAD_ERROR });

    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/aria-errormessage="[^"]+-error"/);
    expect(html).toMatch(/role="alert"[^>]*>بارگذاری فرزندان ناموفق بود/);
  });

  it("shows no error or retry once the load succeeds", () => {
    const html = render({
      childOptions: [makeChild("c1", "سارا محمدی", "sara@example.com")],
    });

    expect(html).not.toContain(LOAD_ERROR);
    expect(html).not.toContain("<button");
    expect(html).not.toContain('aria-invalid="true"');
  });

  it("labels each option by name, falling back to the email", () => {
    const html = render({
      childOptions: [
        makeChild("c1", "سارا محمدی", "sara@example.com"),
        makeChild("c2", "", "ali@example.com"),
      ],
    });

    expect(html).toContain("سارا محمدی");
    expect(html).toContain("ali@example.com");
  });
});
