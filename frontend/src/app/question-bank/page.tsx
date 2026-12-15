import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { QuestionBankWorkspace } from "@/components/exams/QuestionBankWorkspace";

export const metadata: Metadata = {
  title: "بانک سوال | Novis",
  description: "مدیریت بانک سوال توسط معلم و مدیر",
};

export default function QuestionBankPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <QuestionBankWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
