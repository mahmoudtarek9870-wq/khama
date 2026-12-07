"use client";

import React, { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-[#FAF8F5] text-[#141414] flex items-center justify-center p-6 font-sans antialiased">
        <div className="max-w-md w-full rounded-3xl bg-white border border-[#E6E0D6] p-8 text-center space-y-5 shadow-xs">
          <p className="text-xs font-extrabold tracking-widest text-[#A45A45]">
            MERSAL · مرسال
          </p>
          <h1 className="text-xl font-extrabold">
            حدث خطأ غير متوقع | Unexpected Error
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            تم تسجيل المشكلة تلقائياً لفريق الدعم الفني. يمكنك إعادة المحاولة أو
            العودة للصفحة الرئيسية.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="px-6 py-2.5 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
            >
              إعادة المحاولة / Try Again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="px-5 py-2.5 rounded-full border border-[#E6E0D6] text-sm font-bold text-[#141414] hover:border-[#141414] transition"
            >
              الرئيسية / Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
