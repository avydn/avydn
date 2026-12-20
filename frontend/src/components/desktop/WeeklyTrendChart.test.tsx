import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeeklyTrendChart } from "./WeeklyTrendChart";

const POINTS = [
  { weekLabel: "۵ هفته پیش", score: 40, peerAverage: 30 },
  { weekLabel: "۴ هفته پیش", score: 80, peerAverage: 60 },
  { weekLabel: "این هفته", score: 20, peerAverage: 10 },
];

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("WeeklyTrendChart responsive layout (#199)", () => {
  const html = renderToStaticMarkup(<WeeklyTrendChart points={POINTS} />);

  it("lets every column shrink and keeps the desktop gap", () => {
    expect(html).toContain('class="flex h-32 items-end gap-1.5 sm:gap-2"');
    expect(occurrences(html, "min-w-0 flex-1 flex-col")).toBe(POINTS.length);
  });

  it("makes the week labels full-width and shrinkable before truncating", () => {
    expect(occurrences(html, "w-full min-w-0 truncate")).toBe(POINTS.length);
  });

  it("keeps bar heights percentage-based against the max score", () => {
    expect(html).toContain('style="height:50%"'); // 40 / 80
    expect(html).toContain('style="height:100%"'); // 80 / 80
    expect(html).toContain('style="height:25%"'); // 20 / 80
    expect(html).not.toMatch(/style="height:\d+px"/);
  });

  it("renders nothing for empty data (the shell owns the empty state)", () => {
    expect(renderToStaticMarkup(<WeeklyTrendChart points={[]} />)).not.toContain(
      "min-w-0 flex-1",
    );
  });
});
