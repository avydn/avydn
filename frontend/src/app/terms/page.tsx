import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS_SECTIONS } from "@/lib/legal/documents";

export const metadata: Metadata = {
  title: "قوانین استفاده | Novis",
  description: "شرایط استفاده از حساب و اشتراک Novis برای دانش‌آموز و ولی",
};

export default function TermsRoute() {
  return (
    <LegalPage
      title="قوانین استفاده"
      description="شرایط حساب، اشتراک دانش‌آموز، و استفادهٔ مجاز از معلم هوشمند."
      sections={TERMS_SECTIONS}
    />
  );
}
