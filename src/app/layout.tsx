import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Cairo, Alexandria } from "next/font/google";
import "./globals.css";
import { AuthCartProvider } from "@/components/AuthCartProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
});

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-alexandria",
});

export const metadata: Metadata = {
  title: "خامة | KHAMA — منصة البراندات المصرية المحلية",
  description:
    "اكتشف وتسوق أحدث إصدارات براندات الملابس المصرية الناشئة — ستريت وير، بيزكس قطن مصري، أزياء محتشمة ودنيم بتوصيل لجميع المحافظات.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${cairo.variable} ${alexandria.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF8F5] text-[#141414] selection:bg-[#141414] selection:text-[#FAF8F5]">
        <AuthCartProvider>
          <Suspense
            fallback={
              <div className="h-[104px] bg-[#FAF8F5] border-b border-[#E6E0D6]" />
            }
          >
            <Navbar />
          </Suspense>
          <main className="flex-1">{children}</main>
          <Footer />
        </AuthCartProvider>
      </body>
    </html>
  );
}
