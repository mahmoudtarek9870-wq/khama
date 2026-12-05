"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, LockKeyhole } from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";

  const token = searchParams.get("token")?.trim() ?? "";
  const isActivation = searchParams.get("mode") === "activate";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      showToast(
        isEn
          ? "Invalid or missing link token"
          : "رمز التفعيل أو الاستعادة غير موجود",
        "error"
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast(
        isEn ? "Passwords do not match" : "كلمتا المرور غير متطابقتين",
        "error"
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Could not update password" : "تعذر تعيين كلمة المرور"),
          "error"
        );
        return;
      }
      setDone(true);
      showToast(
        isActivation
          ? isEn
            ? "Vendor account activated! Please sign in."
            : "تم تفعيل حساب المتجر بنجاح! يمكنك تسجيل الدخول الآن."
          : isEn
          ? "Password updated! Please sign in."
          : "تم تحديث كلمة المرور بنجاح! سجل دخولك الآن."
      );
      setTimeout(() => {
        router.push(isActivation ? "/auth?activated=1" : "/auth?reset=1");
      }, 1200);
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center mx-auto">
            {isActivation ? (
              <LockKeyhole className="w-6 h-6 text-[#A45A45]" />
            ) : (
              <KeyRound className="w-6 h-6 text-[#A45A45]" />
            )}
          </div>
          <h1 className="text-xl font-extrabold text-[#141414]">
            {isActivation
              ? isEn
                ? "Activate Vendor Account"
                : "تفعيل حساب المتجر"
              : isEn
              ? "Set a New Password"
              : "تعيين كلمة مرور جديدة"}
          </h1>
          <p className="text-xs text-stone-500">
            {isEn
              ? "Choose a strong password (at least 8 characters, including a letter and a number)."
              : "اختر كلمة مرور قوية (8 أحرف على الأقل تتضمن حرفاً إنجليزياً ورقماً واحداً)."}
          </p>
        </div>

        {!token ? (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-700 text-center space-y-3">
            <p className="font-bold">
              {isEn
                ? "The activation or reset link is invalid or incomplete."
                : "رابط التفعيل أو الاستعادة غير مكتمل أو غير صالح."}
            </p>
            <Link
              href="/auth"
              className="inline-flex items-center gap-1.5 font-extrabold text-[#141414] underline"
            >
              <span>{isEn ? "Back to Sign In" : "العودة لتسجيل الدخول"}</span>
            </Link>
          </div>
        ) : done ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
            <p className="text-sm font-extrabold text-emerald-900">
              {isEn ? "Password saved successfully" : "تم حفظ كلمة المرور بنجاح"}
            </p>
            <p className="text-xs text-emerald-700">
              {isEn ? "Redirecting to sign in..." : "جاري تحويلك لتسجيل الدخول..."}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "New Password" : "كلمة المرور الجديدة"}
              </label>
              <input
                suppressHydrationWarning
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Confirm Password" : "تأكيد كلمة المرور"}
              </label>
              <input
                suppressHydrationWarning
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <button
              suppressHydrationWarning
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {loading
                  ? isEn
                    ? "Saving..."
                    : "جاري الحفظ..."
                  : isActivation
                  ? isEn
                    ? "Activate & Save Password"
                    : "تفعيل المتجر وحفظ كلمة المرور"
                  : isEn
                  ? "Update Password"
                  : "تحديث كلمة المرور"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="text-center pt-2 border-t border-stone-100">
          <Link
            href="/auth"
            className="text-xs font-bold text-stone-500 hover:text-[#141414]"
          >
            {isEn ? "Back to Sign In" : "العودة لصفحة الدخول"}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-4 py-12">
          <div className="h-64 rounded-3xl bg-white border border-[#E6E0D6] animate-pulse" />
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
