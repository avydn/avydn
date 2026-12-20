import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { toFaDigits } from "@/lib/calendar/jalali";
import type { SubjectScore } from "@/lib/dashboard/types";
import { SubjectComparison } from "./SubjectComparison";

const SCORES: SubjectScore[] = [
  { subject: "math", score: 87, peerAverage: 62 },
  { subject: "physics", score: 74, peerAverage: 91 },
];

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

// #205: the progress bar is decorative; the values are already readable text.
describe("SubjectComparison readable values (#205)", () => {
  const html = renderToStaticMarkup(<SubjectComparison scores={SCORES} />);

  it("does not repeat the text through a role=img bar", () => {
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("aria-label=");
  });

  it("labels the score and the peer average in the text", () => {
    expect(html).toContain("نمره: ");
    expect(html).toContain("هم‌پایه ");
  });

  it("announces every value exactly once", () => {
    for (const score of SCORES) {
      expect(occurrences(html, toFaDigits(score.score))).toBe(1);
      expect(occurrences(html, toFaDigits(score.peerAverage))).toBe(1);
    }
  });
});
