import type { Metadata } from "next";
import { Syne, Vazirmatn } from "next/font/google";
import { Providers } from "./providers";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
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
