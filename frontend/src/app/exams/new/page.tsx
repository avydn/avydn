import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ExamBuilderWorkspace } from "@/components/exams/ExamBuilderWorkspace";

export const metadata: Metadata = {
  title: "ساخت آزمون | Novis",
  description: "ساخت آزمون از بانک سوال یا تولید خودکار",
};

export default function NewExamPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ExamBuilderWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
