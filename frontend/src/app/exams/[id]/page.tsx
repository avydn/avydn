import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ExamDetailWorkspace } from "@/components/exams/ExamDetailWorkspace";

export const metadata: Metadata = {
  title: "جزئیات آزمون | Novis",
  description: "مشاهده سوالات و دانلود PDF آزمون",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ExamDetailPage({ params }: PageProps) {
  const { id } = await params;
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ExamDetailWorkspace examId={id} />
      </AppShell>
    </AuthGuard>
  );
}
