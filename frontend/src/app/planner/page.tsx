import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { PlannerWorkspace } from "@/components/planner/PlannerWorkspace";

export const metadata: Metadata = {
  title: "برنامه\u200cریزی | Novis",
  description: "ساخت و اعمال برنامه پیشنهادی مطالعه",
};

export default function PlannerPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <PlannerWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
