import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ReportsWorkspace } from "@/components/reports/ReportsWorkspace";

export const metadata: Metadata = {
  title: "کارنامه | Novis",
  description: "گزارش غیررسمی پیشرفت و تخمین رتبه",
};

export default function ReportsPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ReportsWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
