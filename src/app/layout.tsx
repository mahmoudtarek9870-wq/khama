import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Cairo, Alexandria } from "next/font/google";
import "./globals.css";
import { AuthCartProvider } from "@/components/AuthCartProvider";
import { LocaleServerShell } from "@/components/LocaleServerShell";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-cairo",
});

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
  variable: "--font-alexandria",
});

function resolveMetadataBase(): URL {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL?.trim(),
    process.env.APP_BASE_URL?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : "",
    process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim()}`
      : "",
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      return new URL(raw);
    } catch {
      // keep checking fallbacks
    }
  }
  return new URL("http://127.0.0.1:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "مرسال | MERSAL — منصة المتاجر المصرية المحلية",
  description:
    "اكتشف وتسوق أحدث إصدارات متاجر الملابس المصرية — ستريت وير، بيزك قطن مصري، أزياء محتشمة ودنيم بتوصيل لجميع المحافظات.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/mersal-icon.jpg", type: "image/jpeg" }],
  },
  openGraph: {
    title: "مرسال | MERSAL — منصة المتاجر المصرية المحلية",
    description:
      "اكتشف وتسوق أحدث إصدارات متاجر الملابس المصرية — ستريت وير، بيزك قطن مصري، أزياء محتشمة ودنيم بتوصيل لجميع المحافظات.",
    images: ["/mersal-icon.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const initScript = `
    (function () {
      try {
        var mode = localStorage.getItem("mersal_theme") || "system";
        var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        var isDark = mode === "dark" || (mode === "system" && prefersDark);
        document.documentElement.classList.toggle("dark", isDark);
        document.documentElement.style.colorScheme = isDark ? "dark" : "light";

        var match = document.cookie.match(/(?:^|; )mersal_locale=(en|ar)(?:;|$)/);
        var loc = match ? match[1] : "ar";
        document.documentElement.lang = loc;
        document.documentElement.dir = loc === "en" ? "ltr" : "rtl";
      } catch (e) {}
    })();
  `;

  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${cairo.variable} ${alexandria.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#FAF8F5] text-[#141414] selection:bg-[#141414] selection:text-[#FAF8F5]">
        <Suspense
          fallback={<div className="min-h-screen bg-[#FAF8F5]" />}
        >
          <LocaleServerShell>
            <AuthCartProvider>
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
            </AuthCartProvider>
          </LocaleServerShell>
        </Suspense>
      </body>
    </html>
  );
}
