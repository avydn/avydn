import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ExamTakeWorkspace } from "@/components/exams/ExamTakeWorkspace";

export const metadata: Metadata = {
  title: "شرکت در آزمون | Novis",
  description: "پاسخگویی به سوالات آزمون و ارسال آن",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ExamTakePage({ params }: PageProps) {
  const { id } = await params;
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ExamTakeWorkspace examId={id} />
      </AppShell>
    </AuthGuard>
  );
}
