import type { Metadata } from "next";
import localFont from "next/font/local";
import { Providers } from "./providers";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

// Self-hosted variable fonts (Fontsource OFL builds in src/assets/fonts;
// SIL OFL 1.1 — see vazirmatn-OFL.txt / syne-OFL.txt alongside the woff2 files).
// Replaces next/font/google, whose build-time fetch to fonts.googleapis.com
// made CI/builds fail whenever Google Fonts was unreachable (run 49615297843).
const vazirmatn = localFont({
  src: [
    {
      path: "../assets/fonts/vazirmatn-arabic-wght-normal.woff2",
      weight: "100 900",
      style: "normal",
    },
    {
      path: "../assets/fonts/vazirmatn-latin-wght-normal.woff2",
      weight: "100 900",
      style: "normal",
    },
  ],
  variable: "--font-vazirmatn",
  display: "swap",
  fallback: ["Tahoma", "sans-serif"],
});

const syne = localFont({
  src: [
    {
      path: "../assets/fonts/syne-latin-wght-normal.woff2",
      weight: "400 800",
      style: "normal",
    },
  ],
  variable: "--font-syne",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Novis | نوویس — یادگیری هوشمند مطابق کتاب درسی",
  description:
    "پلتفرم هوشمند آموزشی برای پایه‌های اول تا دوازدهم. معلم خصوصی هوش مصنوعی منطبق با کتب رسمی وزارت آموزش و پرورش — برای دانش‌آموز، ولی، معلم و مدیر مدرسه.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fa"
      dir="rtl"
      suppressHydrationWarning
      className={`${vazirmatn.variable} ${syne.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans text-foreground bg-background">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
