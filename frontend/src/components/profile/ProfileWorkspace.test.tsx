import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

import type { User } from "@/lib/auth/types";
import { LinkedChildCard } from "./ProfileWorkspace";

const ERROR = "دریافت لیست فرزندان ناموفق بود. دوباره تلاش کنید.";
const EMPTY =
  "هنوز حساب دانش‌آموزی با این کد دعوت پیدا نشد. کد را ذخیره کنید تا فرزند به حساب شما وصل شود.";

const child: User = {
  id: "child-1",
  email: "sara@example.com",
  role: "student",
  emailVerified: true,
  profile: { fullName: "سارا محمدی", subjects: [], completed: true },
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("ProfileWorkspace linked child load (#248)", () => {
  it("shows the children error with a retry instead of the not-found copy", () => {
    const html = renderToStaticMarkup(
      <LinkedChildCard child={null} error={ERROR} onRetry={vi.fn()} />,
    );

    expect(html).toContain(ERROR);
    expect(html).toContain("تلاش دوباره");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain(EMPTY);
  });

  it("keeps the error visible even when a child was loaded before", () => {
    const html = renderToStaticMarkup(
      <LinkedChildCard child={child} error={ERROR} onRetry={vi.fn()} />,
    );

    expect(html).toContain(ERROR);
    expect(html).not.toContain(EMPTY);
  });

  it("shows the not-found copy only after a successful empty load", () => {
    const html = renderToStaticMarkup(<LinkedChildCard child={null} ready />);

    expect(html).toContain(EMPTY);
    expect(html).not.toContain(ERROR);
  });

  it("does not show the not-found copy while the load is still pending", () => {
    const html = renderToStaticMarkup(
      <LinkedChildCard child={null} ready={false} />,
    );

    expect(html).toContain("در حال بررسی اتصال فرزند…");
    expect(html).not.toContain(EMPTY);
  });

  it("shows the recovered child normally", () => {
    const html = renderToStaticMarkup(<LinkedChildCard child={child} ready />);

    expect(html).toContain("سارا محمدی");
    expect(html).not.toContain(EMPTY);
    expect(html).not.toContain(ERROR);
  });
});
