import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { TasksWorkspace } from "@/components/tasks/TasksWorkspace";

export const metadata: Metadata = {
  title: "تسک‌ها | Novis",
  description: "تعریف، مدیریت و پیگیری تسک‌های آموزشی در میز کار Novis",
};

export default function TasksPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <TasksWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
