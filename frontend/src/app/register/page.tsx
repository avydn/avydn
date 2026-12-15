import type { Metadata } from "next";
import Link from "next/link";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "ثبت‌نام | Novis",
  description: "ساخت حساب رایگان دانش‌آموز یا ولی در Novis",
};

export default function RegisterPage() {
  return (
    <AuthGuard guestOnly>
      <AuthShell
        title="ساخت حساب رایگان"
        subtitle="نقش خود را انتخاب کنید. پس از ثبت‌نام، لینک تأیید به ایمیلتان می‌آید."
        footer={
          <>
            قبلاً ثبت‌نام کرده‌اید؟{" "}
            <Link href="/login" className="font-semibold text-primary-deep hover:underline">
              ورود
            </Link>
            <span className="mt-2 block text-xs">
              <Link href="/terms" className="font-semibold text-primary-deep hover:underline">
                قوانین استفاده
              </Link>
              {" · "}
              <Link href="/privacy" className="font-semibold text-primary-deep hover:underline">
                حریم خصوصی
              </Link>
            </span>
          </>
        }
      >
        <RegisterForm />
      </AuthShell>
    </AuthGuard>
  );
}
