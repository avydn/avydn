import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ExamAnalyticsWorkspace } from "@/components/exams/ExamAnalyticsWorkspace";

export const metadata: Metadata = {
  title: "تحلیل آزمون | Novis",
  description: "تحلیل عملکرد آزمونی و تحلیل سوالات",
};

export default function ExamAnalysisPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ExamAnalyticsWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
