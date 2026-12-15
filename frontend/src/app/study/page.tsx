import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { StudyWorkspace } from "@/components/study/StudyWorkspace";

export const metadata: Metadata = {
  title: "مطالعه | Novis",
  description: "ثبت جلسات مطالعه، زمانسنج و آمار هفتگی و ماهانه",
};

export default function StudyPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <StudyWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
