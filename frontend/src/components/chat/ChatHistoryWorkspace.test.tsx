import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { ShamsiDateField } from "@/components/tasks/ShamsiDateField";
import { ChatHistoryWorkspace } from "./ChatHistoryWorkspace";

const LIMIT_NOTE =
  "فیلتر درس و تاریخ فقط روی گفتگوهای بارگذاری‌شده اعمال می‌شود.";

describe("ChatHistoryWorkspace filters (#194)", () => {
  it("renders the Shamsi date field instead of a Gregorian date input", () => {
    const html = renderToStaticMarkup(<ChatHistoryWorkspace />);

    expect(html).not.toContain('type="date"');
    expect(html).toContain("از تاریخ");
    expect(html).toContain('aria-label="روز شمسی"');
    expect(html).toContain('aria-label="ماه شمسی"');
    expect(html).toContain('aria-label="سال شمسی"');
    // No date filter until the user picks one.
    expect(html).toContain("تا انتخاب تاریخ، فیلتری اعمال نمی‌شود.");
  });

  it("starts with the server counter and no limitation note", () => {
    const html = renderToStaticMarkup(<ChatHistoryWorkspace />);

    expect(html).toContain("۰ گفتگو یافت شد");
    expect(html).not.toContain(LIMIT_NOTE);
    expect(html).not.toContain("گفتگوی بارگذاری‌شده");
  });
});

describe("ShamsiDateField ISO day-key round-trip (#194)", () => {
  it("selects the Jalali equivalent of an ISO day key", () => {
    // 2024-03-20 is 1 Farvardin 1403.
    const html = renderToStaticMarkup(
      <ShamsiDateField label="از تاریخ" value="2024-03-20" onChange={vi.fn()} />,
    );

    expect(html).toMatch(/<option[^>]*selected[^>]*>۱<\/option>/);
    expect(html).toMatch(/<option[^>]*selected[^>]*>فروردین<\/option>/);
    expect(html).toMatch(/<option[^>]*selected[^>]*>۱۴۰۳<\/option>/);
  });
});
