import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ChatWorkspace } from "@/components/chat/ChatWorkspace";

export const metadata: Metadata = {
  title: "معلم هوشمند | Novis",
  description: "گفتگو با معلم هوشمند Novis و مرور تاریخچه مکالمات",
};

function ChatLoading() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div
        className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
        role="status"
        aria-label="در حال بارگذاری"
      />
    </div>
  );
}

export default function ChatPage() {
  return (
    <AuthGuard requireAuth requireProfile>
      <AppShell variant="workspace">
        <Suspense fallback={<ChatLoading />}>
          <ChatWorkspace />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
