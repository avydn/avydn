import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { toFaDigits } from "@/lib/calendar/jalali";
import type { SubjectScore, WeeklyPoint } from "@/lib/dashboard/types";
import { LineChart, RadarChart } from "./charts";

const SCORES: SubjectScore[] = [
  { subject: "math", score: 87, peerAverage: 62 },
  { subject: "physics", score: 74, peerAverage: 91 },
  { subject: "chemistry", score: 53, peerAverage: 48 },
];

const POINTS: WeeklyPoint[] = [
  { weekLabel: "هفته اول", score: 65, peerAverage: 50 },
  { weekLabel: "هفته دوم", score: 72, peerAverage: 60 },
  { weekLabel: "هفته سوم", score: 58, peerAverage: 66 },
];

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

// #205: the SVG is decorative and every value lives once in an sr-only table.
describe("dashboard chart text alternatives (#205)", () => {
  const radar = renderToStaticMarkup(<RadarChart scores={SCORES} />);

  it("hides the radar SVG and exposes a single sr-only table with a caption", () => {
    expect(radar).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(radar).not.toContain('role="img"');
    expect(radar).not.toContain("aria-label=");
    expect(occurrences(radar, "<table")).toBe(1);
    expect(radar).toContain('<table class="sr-only">');
    expect(radar).toContain("<caption>نمره دروس و میانگین هم‌پایه</caption>");
    expect(radar).toContain(
      "مقایسه نمره هر درس با میانگین هم‌پایه؛ مقادیر در جدول جایگزین متن آمده است.",
    );
  });

  it("lists subject, own score and peer average once per radar row", () => {
    expect(radar).toContain('<th scope="col">درس</th>');
    expect(radar).toContain('<th scope="col">نمره من</th>');
    expect(radar).toContain('<th scope="col">میانگین هم‌پایه</th>');
    expect(occurrences(radar, "<tr>")).toBe(SCORES.length + 1);

    for (const score of SCORES) {
      expect(occurrences(radar, toFaDigits(score.score))).toBe(1);
      expect(occurrences(radar, toFaDigits(score.peerAverage))).toBe(1);
    }
  });

  it("uses the parent wording for the radar score column", () => {
    const parent = renderToStaticMarkup(<RadarChart scores={SCORES} audience="parent" />);

    expect(parent).toContain('<th scope="col">نمره فرزند</th>');
    expect(parent).not.toContain('<th scope="col">نمره من</th>');
  });

  const line = renderToStaticMarkup(<LineChart points={POINTS} />);

  it("hides the line SVG and exposes week/score rows in an sr-only table", () => {
    expect(line).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(line).not.toContain('role="img"');
    expect(line).not.toContain("aria-label=");
    expect(occurrences(line, "<table")).toBe(1);
    expect(line).toContain('<table class="sr-only">');
    expect(line).toContain("<caption>امتیاز هفتگی</caption>");
    expect(line).toContain('<th scope="col">هفته</th>');
    expect(line).toContain('<th scope="col">امتیاز</th>');
    expect(line).toContain(
      "روند هفتگی امتیاز؛ مقادیر در جدول جایگزین متن آمده است.",
    );
  });

  it("lists every week and score once for the line chart", () => {
    expect(occurrences(line, "<tr>")).toBe(POINTS.length + 1);

    for (const point of POINTS) {
      expect(line).toContain(`<th scope="row">${point.weekLabel}</th>`);
      expect(occurrences(line, toFaDigits(point.score))).toBe(1);
    }
  });
});
