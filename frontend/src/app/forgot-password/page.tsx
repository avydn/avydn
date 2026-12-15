import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "بازیابی رمز | Novis",
  description: "بازیابی رمز عبور حساب Novis",
};

export default function ForgotPasswordPage() {
  return (
    <AuthGuard guestOnly>
      <AuthShell
        title="فراموشی رمز عبور"
        subtitle="اگر حسابی با این ایمیل وجود داشته باشد و تأیید شده باشد، لینک بازیابی برایتان می‌آید. پیوند تا ۶۰ دقیقه معتبر است."
      >
        <ForgotPasswordForm />
      </AuthShell>
    </AuthGuard>
  );
}
