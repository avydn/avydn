import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { QuestionEditorWorkspace } from "@/components/exams/QuestionEditorWorkspace";

export const metadata: Metadata = {
  title: "ویرایش سوال | Novis",
  description: "ویرایش سوال بانک",
};

export default async function QuestionEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <QuestionEditorWorkspace questionId={id} />
      </AppShell>
    </AuthGuard>
  );
}
