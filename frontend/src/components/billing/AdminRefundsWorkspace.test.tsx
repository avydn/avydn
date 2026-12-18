import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({ role: "platform_admin" }));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: {
      role: authState.role,
      profile: { completed: true, fullName: "مدیر پلتفرم" },
    },
    logout: vi.fn(),
  }),
}));

vi.mock("@/lib/api/billing", () => ({
  listAdminRefunds: vi.fn(async () => []),
  approveRefund: vi.fn(async () => ({})),
  rejectRefund: vi.fn(async () => ({})),
}));

import { AdminRefundsWorkspace } from "./AdminRefundsWorkspace";

// No DOM in the node test environment, so this asserts only what SSR can
// prove: the admin queue shell renders with no confirmation dialog, and
// non-admins are gated. The confirm -> single request -> failure feedback
// wiring is covered by admin-refund-flow.test.ts (#184).
describe("AdminRefundsWorkspace refund confirmation (#184)", () => {
  afterEach(() => {
    authState.role = "platform_admin";
  });

  it("renders the admin queue with no confirmation dialog before any action", () => {
    authState.role = "platform_admin";
    const html = renderToStaticMarkup(<AdminRefundsWorkspace />);

    expect(html).toContain("درخواست‌های استرداد");
    expect(html).toContain("در حال بارگذاری…");
    expect(html).not.toContain('role="dialog"');
  });

  it.each(["student", "parent", "teacher", "school_admin"])(
    "hides the refund queue from %s",
    (role) => {
      authState.role = role;
      const html = renderToStaticMarkup(<AdminRefundsWorkspace />);

      expect(html).toContain("فقط برای مدیر پلتفرم");
      expect(html).not.toContain("در حال بارگذاری…");
      expect(html).not.toContain('role="dialog"');
    },
  );
});
