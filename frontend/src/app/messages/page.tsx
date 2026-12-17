import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { MessagingWorkspace } from "@/components/messaging/MessagingWorkspace";

export const metadata: Metadata = {
  title: "پیام‌ها | Novis",
  description: "گفتگوی دمو با پشتیبانی Novis",
};

export default function MessagesPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <MessagingWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
