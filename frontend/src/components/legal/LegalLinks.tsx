import Link from "next/link";

const LINK_CLASS = "font-semibold text-primary-deep hover:underline";

export function TermsLink() {
  return (
    <Link href="/terms" className={LINK_CLASS}>
      قوانین استفاده
    </Link>
  );
}

export function PrivacyLink() {
  return (
    <Link href="/privacy" className={LINK_CLASS}>
      حریم خصوصی
    </Link>
  );
}

export function LegalInlineLinks() {
  return (
    <>
      <TermsLink /> و <PrivacyLink />
    </>
  );
}
