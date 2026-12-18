import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useRouter: () => ({ replace: vi.fn() }),
}));

const viewport = vi.hoisted(() => ({ mobile: false }));

vi.mock("@/lib/hooks/use-media-query", () => ({
  useIsMobile: () => viewport.mobile,
}));

const authState = vi.hoisted(() => ({ role: "student" }));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: {
      role: authState.role,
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

import { AppShell, pageTitle } from "./AppShell";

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

describe("AppShell mobile drawer (#125)", () => {
  it("keeps the closed drawer out of the tab order below lg but visible on desktop", () => {
    const html = renderToStaticMarkup(
      <AppShell>
        <p>محتوا</p>
      </AppShell>,
    );

    const aside = html.match(/<aside[^>]*id="app-sidebar"[^>]*>/)?.[0] ?? "";
    expect(aside).not.toBe("");
    // visibility:hidden removes the closed drawer's links from Tab and the
    // accessibility tree below lg; at lg it is a static sidebar, so the
    // max-lg variant must leave it visible there.
    expect(aside).toContain("max-lg:invisible");
    expect(aside).not.toContain("max-lg:visible");
    expect(aside).toContain("lg:translate-x-0");
  });
});

describe("AppShell page titles (#48)", () => {
  // One row per real route under frontend/src/app that renders AppShell.
  const routes: Array<[string, string]> = [
    ["/home", "داشبورد"],
    ["/profile", "پروفایل"],
    ["/billing", "اشتراک"],
    ["/billing/result", "نتیجه پرداخت"],
    ["/chat", "معلم هوشمند"],
    ["/chat/history", "تاریخچه گفتگو"],
    ["/chat/conv-1", "گفتگو"],
    ["/tasks", "تسک‌ها"],
    ["/study", "مطالعه"],
    ["/planner", "برنامه‌ریزی"],
    ["/messages", "پیام‌ها"],
    ["/reports", "کارنامه"],
    ["/exams", "آزمون‌ساز"],
    ["/exams/new", "ساخت آزمون"],
    ["/exams/analysis", "تحلیل آزمون"],
    ["/exams/exam-1", "جزئیات آزمون"],
    ["/exams/exam-1/take", "شرکت در آزمون"],
    ["/exams/attempts/attempt-1/result", "نتیجه آزمون"],
    ["/question-bank", "بانک سوال"],
    ["/question-bank/new", "سوال جدید"],
    ["/question-bank/question-1", "ویرایش سوال"],
    ["/admin/knowledge", "دانشنامه"],
    ["/admin/refunds", "استرداد‌ها"],
  ];

  it.each(routes)("%s shows %s", (path, title) => {
    expect(pageTitle(path)).toBe(title);
  });

  it("never falls back to the generic brand title", () => {
    const paths = [
      ...routes.map(([path]) => path),
      "/unknown",
      "/unknown/deeper",
      "/exams/exam-1/unknown",
      "/chat/conv-1/unknown",
      "/billing-extra",
    ];
    for (const path of paths) {
      expect(pageTitle(path)).not.toBe("Novis");
    }
  });

  it("falls back to the nearest parent section for unmapped child routes", () => {
    expect(pageTitle("/exams/exam-1/unknown")).toBe("آزمون‌ساز");
    expect(pageTitle("/chat/conv-1/unknown")).toBe("معلم هوشمند");
    expect(pageTitle("/billing/unknown")).toBe("اشتراک");
  });

  it("falls back to the home title when there is no parent section", () => {
    expect(pageTitle("/unknown")).toBe("داشبورد");
    expect(pageTitle("/billing-extra")).toBe("داشبورد");
  });

  it("tolerates trailing slashes", () => {
    expect(pageTitle("/exams/new/")).toBe("ساخت آزمون");
    expect(pageTitle("/chat/history/")).toBe("تاریخچه گفتگو");
  });
});

describe("AppShell admin navigation (#184)", () => {
  function renderAs(role: string) {
    authState.role = role;
    try {
      return renderToStaticMarkup(
        <AppShell>
          <p>محتوا</p>
        </AppShell>,
      );
    } finally {
      authState.role = "student";
    }
  }

  it("shows the refunds item to platform admins", () => {
    const html = renderAs("platform_admin");
    expect(html).toContain('href="/admin/refunds"');
    expect(html).toContain("استرداد‌ها");
  });

  it.each(["student", "parent", "teacher", "school_admin"])(
    "never shows the refunds item to %s",
    (role) => {
      expect(renderAs(role)).not.toContain('href="/admin/refunds"');
    },
  );
});

describe("AppShell responsive drawer a11y (#185)", () => {
  function renderAt(mobile: boolean) {
    viewport.mobile = mobile;
    try {
      return renderToStaticMarkup(
        <AppShell>
          <p>محتوا</p>
        </AppShell>,
      );
    } finally {
      viewport.mobile = false;
    }
  }

  function asideTag(html: string) {
    return html.match(/<aside[^>]*id="app-sidebar"[^>]*>/)?.[0] ?? "";
  }

  it("inerts the closed drawer on mobile so it leaves the tab order", () => {
    const aside = asideTag(renderAt(true));
    expect(aside).not.toBe("");
    expect(aside).toContain("inert");
    expect(aside).toContain('aria-hidden="true"');
    expect(aside).not.toContain('role="dialog"');
    expect(aside).not.toContain('aria-modal="true"');
  });

  it("never inerts the page content while the drawer is closed", () => {
    for (const mobile of [true, false]) {
      const main = renderAt(mobile).match(/<main[^>]*>/)?.[0] ?? "";
      expect(main).not.toBe("");
      expect(main).not.toContain("inert");
    }
  });

  it("renders the full nav on desktop without inert or aria-hidden", () => {
    const html = renderAt(false);
    const aside = asideTag(html);
    expect(aside).not.toBe("");
    expect(aside).not.toContain("inert");
    expect(aside).not.toContain("aria-hidden");
    expect(aside).toContain('aria-label="ناوبری داشبورد"');
    expect(html).toContain('href="/chat"');
    expect(html).toContain("معلم هوشمند");
  });
});
