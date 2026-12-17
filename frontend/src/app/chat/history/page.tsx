import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ChatHistoryWorkspace } from "@/components/chat/ChatHistoryWorkspace";

export const metadata: Metadata = {
  title: "تاریخچه گفتگو | Novis",
  description: "جستجو، ویرایش و بایگانی گفتگو‌های معلم هوشمند",
};

export default function ChatHistoryPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell>
        <ChatHistoryWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
