import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { BillingWorkspace } from "@/components/billing/BillingWorkspace";

export const metadata: Metadata = {
  title: "اشتراک | Novis",
  description: "ارتقا سهمیه معلم هوشمند Novis با پلن دانش‌آموز",
};

function BillingLoading() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <div
        className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
        role="status"
        aria-label="در حال بارگذاری"
      />
    </div>
  );
}

export default function BillingPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <Suspense fallback={<BillingLoading />}>
          <BillingWorkspace />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
