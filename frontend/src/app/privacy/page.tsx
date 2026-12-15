import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY_SECTIONS } from "@/lib/legal/documents";

export const metadata: Metadata = {
  title: "حریم خصوصی | Novis",
  description:
    "سیاست حداقل داده، رضایت ولی برای دانش‌آموز زیر ۱۸ سال، و عدم افشای متن گفتگو",
};

export default function PrivacyRoute() {
  return (
    <LegalPage
      title="حریم خصوصی"
      description="چه داده‌ای جمع می‌کنیم، چرا، و چه چیزی را به ولی یا شخص ثالث نمی‌دهیم."
      sections={PRIVACY_SECTIONS}
    />
  );
}
