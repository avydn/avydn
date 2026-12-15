import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { KnowledgeAdminWorkspace } from "@/components/knowledge/KnowledgeAdminWorkspace";

export const metadata: Metadata = {
  title: "دانشنامه | Novis",
  description: "مدیریت منابع دانشنامه معلم هوشمند",
};

export default function KnowledgeAdminPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <KnowledgeAdminWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
