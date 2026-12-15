import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { VerifyEmailForm } from "@/components/auth/VerifyEmailForm";

export const metadata: Metadata = {
  title: "تأیید ایمیل | Novis",
  description: "تأیید نشانی ایمیل حساب Novis",
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="تأیید ایمیل"
      subtitle="تا تأیید ایمیل، خرید اشتراک دانش‌آموز ممکن نیست. پلن رایگان در دسترس است."
    >
      <Suspense>
        <VerifyEmailForm />
      </Suspense>
    </AuthShell>
  );
}
