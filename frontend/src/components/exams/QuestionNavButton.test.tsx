import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuestionNavButton } from "./QuestionNavButton";

// No DOM in the node test environment, so this asserts what SSR can prove:
// the question-number button announces its answer state to screen readers
// and keeps a non-color cue for the answered state (#210).
function render(answered: boolean, active = false) {
  return renderToStaticMarkup(
    <QuestionNavButton
      index={4}
      answered={answered}
      active={active}
      onSelect={() => {}}
    />,
  );
}

describe("QuestionNavButton answered state (#210)", () => {
  it("announces an answered question and keeps the check icon", () => {
    const html = render(true);

    expect(html).toContain('aria-label="سوال ۵، پاسخ داده شده"');
    expect(html).toContain("lucide-check");
    expect(html).not.toContain(">۵<");
  });

  it("announces an unanswered question with its Persian number", () => {
    const html = render(false);

    expect(html).toContain('aria-label="سوال ۵، بی‌پاسخ"');
    expect(html).toContain(">۵<");
    expect(html).not.toContain("lucide-check");
  });

  it("marks the active question with aria-current", () => {
    expect(render(false, true)).toContain('aria-current="true"');
  });

  it("does not mark inactive questions as current", () => {
    expect(render(false)).not.toContain("aria-current");
  });
});
