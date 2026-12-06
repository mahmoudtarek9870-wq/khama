"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { PasswordInput } from "@/components/PasswordInput";

export function AdminTwoFactorPanel({
  onChanged,
}: {
  onChanged?: () => void | Promise<void>;
}) {
  const { user, requireAdmin2fa, refreshUser, showToast } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";

  const [setupPassword, setSetupPassword] = useState("");
  const [setupData, setSetupData] = useState<{
    qrSvgDataUrl: string;
    manualKey: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  const [managePassword, setManagePassword] = useState("");
  const [manageCode, setManageCode] = useState("");
  const [busy, setBusy] = useState(false);

  if (!user || user.role !== "ADMIN") return null;

  const isEnabled = Boolean(user.twoFactorEnabled);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(isEn ? `Copied ${label}` : `تم نسخ ${label}`);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStartSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: setupPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error || (isEn ? "Failed to start 2FA setup" : "تعذر بدء الإعداد"),
          "error"
        );
        return;
      }
      setSetupData({
        qrSvgDataUrl: json.qrSvgDataUrl,
        manualKey: json.manualKey,
      });
      setSetupPassword("");
    } finally {
      setBusy(false);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: verifyCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error || (isEn ? "Invalid authenticator code" : "كود التحقق غير صحيح"),
          "error"
        );
        return;
      }
      setBackupCodes(json.backupCodes ?? []);
      setSetupData(null);
      setVerifyCode("");
      await refreshUser();
      if (onChanged) await onChanged();
      showToast(
        isEn
          ? "Two-factor authentication enabled!"
          : "تم تفعيل المصادقة الثنائية بنجاح!"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateBackups = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/backup-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: managePassword,
          code: manageCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Could not regenerate backup codes" : "تعذر إعادة التوليد"),
          "error"
        );
        return;
      }
      setBackupCodes(json.backupCodes ?? []);
      setManagePassword("");
      setManageCode("");
      showToast(
        isEn ? "New backup codes generated" : "تم توليد رموز استرداد جديدة"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: managePassword,
          code: manageCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Could not disable 2FA" : "تعذر تعطيل المصادقة الثنائية"),
          "error"
        );
        return;
      }
      setBackupCodes(null);
      setManagePassword("");
      setManageCode("");
      await refreshUser();
      if (onChanged) await onChanged();
      showToast(
        isEn
          ? "Two-factor authentication disabled"
          : "تم تعطيل المصادقة الثنائية"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-extrabold text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#A45A45]" />
            <span>
              {isEn
                ? "Admin Two-Factor Authentication (TOTP 2FA)"
                : "المصادقة الثنائية لحساب الإدارة (TOTP 2FA)"}
            </span>
          </h2>
          <p className="text-xs text-stone-500">
            {isEn
              ? "Protect super-admin logins using Google Authenticator, Authy, or any RFC 6238 TOTP app."
              : "حماية دخول الإدارة بكود متغير كل 30 ثانية عبر Google Authenticator أو Authy."}
          </p>
        </div>

        <span
          className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 ${
            isEnabled
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-900"
          }`}
        >
          {isEnabled ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
          <span>
            {isEnabled
              ? isEn
                ? "2FA Enabled"
                : "مفعّلة"
              : isEn
              ? "Not Enabled"
              : "غير مفعّلة"}
          </span>
        </span>
      </div>

      {!isEnabled && requireAdmin2fa && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-800 font-bold">
          {isEn
            ? "Strict Admin 2FA policy is active in production. Complete 2FA setup below to unlock administrative endpoints."
            : "سياسة الإلزام بالمصادقة الثنائية مفعّلة في الإنتاج. يرجى إتمام التفعيل أدناه لفتح جميع صلاحيات الإدارة."}
        </div>
      )}

      {backupCodes && backupCodes.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>
                {isEn
                  ? "Save Your Single-Use Backup Codes (Shown Only Once)"
                  : "احفظ رموز الاسترداد أحادية الاستخدام (تظهر هذه المرة فقط)"}
              </span>
            </p>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() =>
                void copyText(
                  backupCodes.join("\n"),
                  isEn ? "backup codes" : "رموز الاسترداد"
                )
              }
              className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isEn ? "Copy All" : "نسخ الكل"}</span>
            </button>
          </div>
          <div
            dir="ltr"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs font-extrabold"
          >
            {backupCodes.map((c) => (
              <div
                key={c}
                className="rounded-lg bg-white border border-amber-200 py-1.5 px-2 text-center"
              >
                {c}
              </div>
            ))}
          </div>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setBackupCodes(null)}
            className="text-xs font-bold text-stone-600 underline cursor-pointer"
          >
            {isEn ? "I have stored these codes safely" : "قمت بحفظ الرموز بأمان"}
          </button>
        </div>
      )}

      {!isEnabled && !setupData && (
        <form
          onSubmit={handleStartSetup}
          className="flex flex-wrap items-center gap-3 pt-1"
        >
          <PasswordInput
            isEn={isEn}
            required
            value={setupPassword}
            onChange={(e) => setSetupPassword(e.target.value)}
            placeholder={
              isEn
                ? "Confirm current password to start setup"
                : "أدخل كلمة المرور الحالية لبدء التفعيل"
            }
            wrapperClassName="relative w-full sm:w-72"
            className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#141414]"
          />
          <button
            suppressHydrationWarning
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {busy
                ? isEn
                  ? "Preparing..."
                  : "جاري التجهيز..."
                : isEn
                ? "Setup 2FA QR"
                : "توليد باركود التفعيل"}
            </span>
          </button>
        </form>
      )}

      {!isEnabled && setupData && (
        <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-4 flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setupData.qrSvgDataUrl}
              alt="Admin 2FA QR"
              className="w-44 h-44 rounded-2xl border border-[#E6E0D6] bg-white p-2"
            />
          </div>
          <div className="md:col-span-8 space-y-3">
            <p className="text-xs font-bold text-stone-700">
              {isEn
                ? "1. Scan the QR code using Google Authenticator or Authy, or enter this secret key manually:"
                : "١. امسح الرمز بتطبيق Google Authenticator أو Authy، أو أدخل المفتاح يدوياً:"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code
                dir="ltr"
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E0D6] text-xs font-mono font-bold select-all"
              >
                {setupData.manualKey}
              </code>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() =>
                  void copyText(
                    setupData.manualKey,
                    isEn ? "secret key" : "المفتاح السري"
                  )
                }
                className="px-2.5 py-1.5 rounded-full border border-[#E6E0D6] bg-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{isEn ? "Copy" : "نسخ"}</span>
              </button>
            </div>

            <form onSubmit={handleEnable} className="space-y-2 pt-1">
              <p className="text-xs font-bold text-stone-700">
                {isEn
                  ? "2. Enter the 6-digit verification code from your app:"
                  : "٢. أدخل الكود السداسي الظاهر في التطبيق لإتمام التفعيل:"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  suppressHydrationWarning
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  dir="ltr"
                  value={verifyCode}
                  onChange={(e) =>
                    setVerifyCode(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="123456"
                  className="w-36 rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2 text-sm font-mono font-extrabold text-center tracking-widest"
                />
                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 cursor-pointer"
                >
                  {isEn ? "Verify & Enable 2FA" : "تحقق وتفعيل 2FA"}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setSetupData(null)}
                  className="px-4 py-2 rounded-full border border-stone-300 text-xs font-bold text-stone-600 cursor-pointer"
                >
                  {isEn ? "Cancel" : "إلغاء"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEnabled && (
        <form
          onSubmit={handleRegenerateBackups}
          className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-3"
        >
          <p className="text-xs font-bold text-stone-700">
            {isEn
              ? "Manage active 2FA (enter current password + 6-digit TOTP code):"
              : "إدارة المصادقة الثنائية النشطة (أدخل كلمة المرور الحالية + كود التطبيق السداسي):"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <PasswordInput
              isEn={isEn}
              required
              value={managePassword}
              onChange={(e) => setManagePassword(e.target.value)}
              placeholder={isEn ? "Current password" : "كلمة المرور الحالية"}
              wrapperClassName="relative w-full sm:w-52"
              className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs"
            />
            <input
              suppressHydrationWarning
              type="text"
              required
              dir="ltr"
              value={manageCode}
              onChange={(e) => setManageCode(e.target.value)}
              placeholder={isEn ? "6-digit TOTP" : "كود TOTP أو استرداد"}
              className="w-full sm:w-44 rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs font-mono"
            />
            <button
              suppressHydrationWarning
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {isEn ? "Regenerate Backup Codes" : "تجديد رموز الاسترداد"}
              </span>
            </button>
            <button
              suppressHydrationWarning
              type="button"
              disabled={busy || !managePassword || !manageCode}
              onClick={handleDisable}
              className="px-4 py-2 rounded-full border border-red-200 text-red-700 bg-red-50 text-xs font-bold hover:bg-red-100 disabled:opacity-40 cursor-pointer"
            >
              {isEn ? "Disable 2FA" : "تعطيل 2FA"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
