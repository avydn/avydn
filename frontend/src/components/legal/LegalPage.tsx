import Link from "next/link";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import {
  LEGAL_UPDATED_FA,
  type LegalSection,
} from "@/lib/legal/documents";

type LegalPageProps = {
  title: string;
  description: string;
  sections: LegalSection[];
};

export function LegalPage({ title, description, sections }: LegalPageProps) {
  return (
    <div className="mesh-light flex min-h-full flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16 lg:px-8">
          <p className="text-xs font-semibold text-primary-deep">Novis · نوویس</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted-fg">{description}</p>
          <p className="mt-1 text-xs text-muted-fg">آخرین به‌روزرسانی: {LEGAL_UPDATED_FA}</p>

          <div className="mt-10 space-y-8">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-base font-extrabold text-foreground">{section.title}</h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p
                    key={`${section.title}-${index}`}
                    className="mt-2 text-sm leading-8 text-muted-fg"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <p className="mt-12 text-sm text-muted-fg">
            <Link href="/terms" className="font-semibold text-primary-deep hover:underline">
              قوانین استفاده
            </Link>
            {" · "}
            <Link href="/privacy" className="font-semibold text-primary-deep hover:underline">
              حریم خصوصی
            </Link>
            {" · "}
            <Link href="/register" className="font-semibold text-primary-deep hover:underline">
              ساخت حساب
            </Link>
          </p>
        </article>
      </main>
      <Footer />
    </div>
  );
}
