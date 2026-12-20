import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

const authState = vi.hoisted(() => ({ role: "teacher" }));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: {
      role: authState.role,
      profile: { completed: true, fullName: "معلم نمونه" },
    },
    logout: vi.fn(),
  }),
}));

import { QuestionEditorWorkspace } from "./QuestionEditorWorkspace";

// No DOM in the node test environment, so this asserts only what SSR can
// prove: the option rows expose their names in the markup (#198).
function render() {
  return renderToStaticMarkup(<QuestionEditorWorkspace />);
}

const DEFAULT_KEYS = ["a", "b", "c", "d"] as const;

describe("QuestionEditorWorkspace option a11y (#198)", () => {
  it("groups the options and correct-answer radios under a named fieldset", () => {
    const html = render();

    expect(html).toMatch(/<fieldset[^>]*>/);
    expect(html).toMatch(/<legend[^>]*>گزینه‌ها و پاسخ صحیح<\/legend>/);
  });

  it("gives every option text input an accessible name from its key", () => {
    const html = render();

    for (const key of DEFAULT_KEYS) {
      expect(html).toContain(`aria-label="متن گزینه ${key}"`);
    }
    expect(html.match(/aria-label="متن گزینه /g)).toHaveLength(DEFAULT_KEYS.length);
  });

  it("keeps the correct-answer radio before the text input in each row", () => {
    const rows = render()
      .split("<li")
      .slice(1)
      .filter((row) => row.includes('name="correctKey"'));

    expect(rows).toHaveLength(DEFAULT_KEYS.length);
    rows.forEach((row, index) => {
      const radio = row.indexOf('name="correctKey"');
      const textInput = row.indexOf(`aria-label="متن گزینه ${DEFAULT_KEYS[index]}"`);
      expect(radio).toBeGreaterThan(-1);
      expect(textInput).toBeGreaterThan(radio);
    });
  });

  it("names the add and remove buttons distinctly", () => {
    const html = render();

    expect(html).toContain("افزودن گزینه");
    expect(html).toContain('aria-label="حذف گزینه d"');
  });
});
