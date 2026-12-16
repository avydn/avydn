import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: {
      role: "student",
      profile: { completed: true, fullName: "سارا احمدی" },
    },
    logout: vi.fn(),
  }),
}));

vi.mock("@/lib/api/messaging", () => ({
  getUnreadCount: vi.fn(async () => 0),
}));

vi.mock("@/components/theme/ThemeToggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/auth/EmailVerifyBanner", () => ({
  EmailVerifyBanner: () => null,
}));

import { AppShell } from "./AppShell";

describe("AppShell skip link (#41)", () => {
  it("renders the skip link before the sidebar and makes main the target", () => {
    const html = renderToStaticMarkup(
      <AppShell>
        <p>محتوا</p>
      </AppShell>,
    );

    const skipLink = html.indexOf('href="#main-content"');
    const sidebar = html.indexOf('id="app-sidebar"');
    expect(skipLink).toBeGreaterThan(-1);
    expect(sidebar).toBeGreaterThan(-1);
    expect(skipLink).toBeLessThan(sidebar);

    expect(html).toMatch(/<main[^>]*id="main-content"/);
    expect(html).toMatch(/<main[^>]*tabindex="-1"/);
  });
});
