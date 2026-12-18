import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({ role: "platform_admin" }));
const billingApi = vi.hoisted(() => ({
  listAdminRefunds: vi.fn(async () => []),
  approveRefund: vi.fn(async () => ({})),
  rejectRefund: vi.fn(async () => ({})),
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: {
      role: authState.role,
      profile: { completed: true, fullName: "مدیر پلتفرم" },
    },
    logout: vi.fn(),
  }),
}));

vi.mock("@/lib/api/billing", () => billingApi);

import { AdminRefundsWorkspace } from "./AdminRefundsWorkspace";

// No DOM in the node test environment, so this asserts the SSR contract: the
// queue renders without any confirmation dialog and without calling the
// approve/reject API. The click -> dialog -> single request flow itself is
// covered by admin-refund-flow.test.ts (#184).
describe("AdminRefundsWorkspace refund confirmation (#184)", () => {
  afterEach(() => {
    authState.role = "platform_admin";
    vi.clearAllMocks();
  });

  it("renders the queue without a dialog and sends nothing before confirmation", () => {
    authState.role = "platform_admin";
    const html = renderToStaticMarkup(<AdminRefundsWorkspace />);

    expect(html).toContain("درخواست‌های استرداد");
    expect(html).toContain("اشتراک لغو می‌شود");
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain("تأیید و استرداد");
    expect(billingApi.approveRefund).not.toHaveBeenCalled();
    expect(billingApi.rejectRefund).not.toHaveBeenCalled();
  });

  it.each(["student", "parent", "teacher", "school_admin"])(
    "hides the refund queue from %s",
    (role) => {
      authState.role = role;
      const html = renderToStaticMarkup(<AdminRefundsWorkspace />);

      expect(html).toContain("فقط برای مدیر پلتفرم");
      expect(html).not.toContain("تأیید و استرداد");
      expect(html).not.toContain('role="dialog"');
      expect(billingApi.approveRefund).not.toHaveBeenCalled();
      expect(billingApi.rejectRefund).not.toHaveBeenCalled();
    },
  );
});
