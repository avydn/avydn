import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ExamResultWorkspace } from "@/components/exams/ExamResultWorkspace";

export const metadata: Metadata = {
  title: "نتیجه آزمون | Novis",
  description: "مشاهده نمره و مرور پاسخ\u200cهای آزمون",
};

type PageProps = {
  params: Promise<{ attemptId: string }>;
};

export default async function ExamResultPage({ params }: PageProps) {
  const { attemptId } = await params;
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ExamResultWorkspace attemptId={attemptId} />
      </AppShell>
    </AuthGuard>
  );
}
