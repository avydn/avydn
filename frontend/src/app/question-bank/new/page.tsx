import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { QuestionEditorWorkspace } from "@/components/exams/QuestionEditorWorkspace";

export const metadata: Metadata = {
  title: "سوال جدید | Novis",
  description: "افزودن سوال به بانک",
};

export default function NewQuestionPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <QuestionEditorWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
