import { toFaDigits } from "@/lib/calendar/jalali";

type WeeklyTrendPoint = {
  weekLabel: string;
  score: number;
};

/**
 * Six-week score bars for the «روند هفتگی» widget (#199). Columns shrink to
 * zero (`min-w-0`) and the labels are full-width shrinkable so the chart fits
 * a 320px viewport instead of pushing the first column outside the page.
 */
export function WeeklyTrendChart({ points }: { points: WeeklyTrendPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.score));

  return (
    <div className="flex h-32 items-end gap-1.5 sm:gap-2">
      {points.map((week) => (
        <div
          key={week.weekLabel}
          className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1"
        >
          <div
            className="w-full rounded-t-md bg-primary/70"
            style={{ height: `${(week.score / max) * 100}%` }}
            title={`${week.weekLabel}: ${toFaDigits(week.score)}`}
            aria-hidden
          />
          <span className="w-full min-w-0 truncate text-center text-[10px] text-muted-fg">
            {week.weekLabel}
          </span>
        </div>
      ))}
    </div>
  );
}
