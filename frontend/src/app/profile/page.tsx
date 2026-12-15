import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/app/AppShell";
import { ProfileWorkspace } from "@/components/profile/ProfileWorkspace";

export const metadata: Metadata = {
  title: "پروفایل | Novis",
  description: "تکمیل و ویرایش پروفایل کاربری",
};

export default function ProfilePage() {
  return (
    <AuthGuard requireAuth>
      <AppShell>
        <ProfileWorkspace />
      </AppShell>
    </AuthGuard>
  );
}
