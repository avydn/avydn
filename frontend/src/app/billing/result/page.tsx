import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { BillingResult } from "@/components/billing/BillingResult";

export const metadata: Metadata = {
  title: "نتیجه پرداخت | Novis",
  description: "وضعیت فعال‌سازی اشتراک Novis",
};

function ResultLoading() {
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

export default function BillingResultPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <Suspense fallback={<ResultLoading />}>
          <BillingResult />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
