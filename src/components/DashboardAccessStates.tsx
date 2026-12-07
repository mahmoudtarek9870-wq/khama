"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, Store } from "lucide-react";

/**
 * Centered minimal loading indicator shown while AuthCartProvider finishes
 * resolving /api/auth/me so protected pages never flash unauthorized UI.
 */
export function DashboardAuthSkeleton({ isEn = false }: { isEn?: boolean }) {
  return (
    <div
      className="min-h-[60vh] flex items-center justify-center px-4 py-16"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="bg-white border border-[#E6E0D6] rounded-3xl px-8 py-10 flex flex-col items-center gap-4 text-center max-w-sm w-full shadow-xs">
        <div
          className="w-9 h-9 rounded-full border-2 border-[#E6E0D6] border-t-[#A45A45] animate-spin"
          aria-hidden="true"
        />
        <div className="space-y-2 w-full">
          <p className="text-xs font-bold text-stone-500">
            {isEn ? "Checking session..." : "جاري التحقق من الجلسة..."}
          </p>
          <div className="h-2.5 w-2/3 mx-auto rounded-full bg-stone-200 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

/**
 * Strict, minimal access-denied card for /admin and /admin/* routes.
 * Deliberately exposes no descriptions, hints, or demo role buttons.
 */
export function AdminUnauthorizedState({ isEn }: { isEn: boolean }) {
  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-20">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-8 sm:p-10 text-center space-y-6">
        <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center mx-auto text-[#A45A45]">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#141414]">
          {isEn
            ? "You are not authorized to access this page"
            : "غير مصرح لك بالدخول لهذه الصفحة"}
        </h1>
        <div>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
          >
            {isEn ? "Back to Home" : "العودة للرئيسية"}
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Clean unauthenticated / unauthorized state for /vendor and /vendor/* routes.
 */
export function VendorGateState({
  mode,
  isEn,
}: {
  mode: "unauthenticated" | "unauthorized";
  isEn: boolean;
}) {
  const isGuest = mode === "unauthenticated";

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-20">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-8 sm:p-10 text-center space-y-6">
        <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center mx-auto text-[#A45A45]">
          {isGuest ? (
            <Store className="w-6 h-6" />
          ) : (
            <ShieldAlert className="w-6 h-6" />
          )}
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-[#141414]">
          {isGuest
            ? isEn
              ? "Please sign in to access the Vendor Dashboard"
              : "يرجى تسجيل الدخول للوصول إلى لوحة تحكم التاجر"
            : isEn
            ? "You are not authorized to access this page"
            : "غير مصرح لك بالدخول لهذه الصفحة"}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {isGuest ? (
            <>
              <Link
                href="/auth"
                className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
              >
                {isEn ? "Sign in" : "تسجيل الدخول"}
              </Link>
              <Link
                href="/sell-with-us"
                className="inline-flex items-center justify-center px-5 py-3 rounded-full border border-[#E6E0D6] text-stone-700 text-sm font-bold hover:border-[#141414] transition"
              >
                {isEn ? "Apply to sell with us" : "قدّم لفتح متجر معنا"}
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
              >
                {isEn ? "Back to Home" : "العودة للرئيسية"}
              </Link>
              <Link
                href="/sell-with-us"
                className="inline-flex items-center justify-center px-5 py-3 rounded-full border border-[#E6E0D6] text-stone-700 text-sm font-bold hover:border-[#141414] transition"
              >
                {isEn ? "Apply to sell with us" : "قدّم لفتح متجر معنا"}
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
