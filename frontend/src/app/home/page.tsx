import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { HomeDashboard } from "@/components/app/HomeDashboard";

export const metadata: Metadata = {
  title: "خانه | Novis",
  description: "داشبورد پیشرفت تحصیلی Novis برای دانش‌آموز و ولی",
};

export default function HomePage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <HomeDashboard />
      </AppShell>
    </AuthGuard>
  );
}
