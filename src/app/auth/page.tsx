"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Heart,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  User as UserIcon,
  UserPlus,
  X,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { MersalLogoMark } from "@/components/MersalLogoMark";
import { PasswordInput } from "@/components/PasswordInput";
import {
  GENDER_PREFERENCES,
  getGenderPreferenceLabel,
  type GenderPreference,
} from "@/lib/gender";

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    authLoading,
    cartCount,
    wishlistIds,
    genderPreference,
    setGenderPreference,
    demoSwitchEnabled,
    googleOAuthEnabled,
    refreshUser,
    logout,
    showToast,
  } = useAuthCart();
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";

  const isResetDone = searchParams.get("reset") === "1";
  const isActivatedDone = searchParams.get("activated") === "1";
  const isOauthTwoFactor = searchParams.get("twoFactor") === "1";
  const oauthError = searchParams.get("oauth_error")?.trim() ?? "";
  const initialModeParam =
    searchParams.get("mode") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register" | "forgot">(
    initialModeParam
  );
  const [twoFactorStep, setTwoFactorStep] = useState(isOauthTwoFactor);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const [emailVerifyStep, setEmailVerifyStep] = useState(false);
  const [verifyEmailAddress, setVerifyEmailAddress] = useState("");
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailOtpCooldown, setEmailOtpCooldown] = useState(0);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [regShoppingPref, setRegShoppingPref] =
    useState<GenderPreference>("ALL");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (!deleteModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deletingAccount) {
        setDeleteModalOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [deleteModalOpen, deletingAccount]);

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (emailOtpCooldown <= 0) return;
    const t = setTimeout(
      () => setEmailOtpCooldown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => clearTimeout(t);
  }, [emailOtpCooldown]);

  const [showSwitchAccount, setShowSwitchAccount] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameSaving, setNameSaving] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSetupSent, setPasswordSetupSent] = useState(false);
  const [securityLoading, setSecurityLoading] = useState(false);

  const [showPhoneVerify, setShowPhoneVerify] = useState(false);
  const [verifyPhoneInput, setVerifyPhoneInput] = useState("");
  const [verifyOtpSentTo, setVerifyOtpSentTo] = useState("");
  const [verifyOtpCode, setVerifyOtpCode] = useState("");
  const [verifyOtpCooldown, setVerifyOtpCooldown] = useState(0);
  const [verifyOtpLoading, setVerifyOtpLoading] = useState(false);

  useEffect(() => {
    if (verifyOtpCooldown <= 0) return;
    const t = setTimeout(
      () => setVerifyOtpCooldown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => clearTimeout(t);
  }, [verifyOtpCooldown]);

  const openVerifyPhone = () => {
    if (!showPhoneVerify) {
      const existingPhone = user?.phone?.trim() ?? "";
      if (/^(\+?20|0)?1[0125]\d{8}$/.test(existingPhone.replace(/[\s-]/g, ""))) {
        setVerifyPhoneInput(existingPhone);
      }
      setVerifyOtpSentTo("");
      setVerifyOtpCode("");
    }
    setShowPhoneVerify((prev) => !prev);
  };

  const handleRequestVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyOtpLoading(true);
    try {
      const res = await fetch("/api/auth/phone/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: verifyPhoneInput,
          purpose: "VERIFY_PHONE",
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to send verification code" : "تعذر إرسال كود التحقق"),
          "error"
        );
        if (typeof data.retryAfterSeconds === "number") {
          setVerifyOtpCooldown(data.retryAfterSeconds);
        }
        return;
      }
      setVerifyOtpSentTo(data.phone || verifyPhoneInput);
      setVerifyOtpCooldown(data.cooldownSeconds ?? 60);
      showToast(
        isEn ? "Verification code sent to your mobile" : "تم إرسال كود التحقق"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setVerifyOtpLoading(false);
    }
  };

  const handleConfirmVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyOtpLoading(true);
    try {
      const res = await fetch("/api/auth/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: verifyOtpSentTo || verifyPhoneInput,
          code: verifyOtpCode,
          purpose: "VERIFY_PHONE",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Invalid verification code" : "كود التحقق غير صحيح"),
          "error"
        );
        return;
      }
      await refreshUser();
      setShowPhoneVerify(false);
      setVerifyOtpSentTo("");
      setVerifyOtpCode("");
      showToast(
        isEn
          ? "Mobile number verified successfully"
          : "تم توثيق رقم الموبايل بنجاح"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setVerifyOtpLoading(false);
    }
  };

  const handleSendPasswordSetupEmail = async () => {
    if (!user?.email) return;
    setSecurityLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, locale }),
      });
      if (!res.ok) {
        const data = await res.json();
        showToast(
          data.error ||
            (isEn ? "Could not send link" : "تعذر إرسال رابط التعيين"),
          "error"
        );
        return;
      }
      setPasswordSetupSent(true);
      showToast(
        isEn
          ? "Password setup link sent to your email"
          : "تم إرسال رابط تعيين كلمة المرور لبريدك"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setSecurityLoading(false);
    }
  };

  const resetAuthFormFields = () => {
    setName("");
    setPhone("");
    setEmail("");
    setIdentifier("");
    setPassword("");
    setRegShoppingPref("ALL");
    setAcceptedTerms(false);
    setForgotFeedback(null);
    setEmailVerifyStep(false);
    setVerifyEmailAddress("");
    setEmailOtpCode("");
    setEmailOtpCooldown(0);
    setCurrentPassword("");
    setNewPassword("");
    setVerifyOtpCode("");
    setVerifyOtpSentTo("");
  };

  const handleSignOut = async () => {
    setShowSwitchAccount(false);
    setShowPasswordForm(false);
    setShowPhoneVerify(false);
    setPasswordSetupSent(false);
    resetAuthFormFields();
    await logout();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to update password" : "تعذر تحديث كلمة المرور"),
          "error"
        );
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setShowPasswordForm(false);
      await refreshUser();
      showToast(
        isEn
          ? "Password updated and other sessions revoked"
          : "تم تغيير كلمة المرور وإنهاء الجلسات الأخرى"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleLogoutAll = async () => {
    setSecurityLoading(true);
    try {
      const res = await fetch("/api/auth/logout-all", { method: "POST" });
      if (!res.ok) {
        showToast(
          isEn ? "Unable to revoke sessions" : "تعذر إنهاء الجلسات",
          "error"
        );
        return;
      }
      localStorage.setItem("khama_manual_logout", "1");
      await refreshUser();
      showToast(
        isEn ? "Signed out from all devices" : "تم تسجيل الخروج من جميع الأجهزة"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: twoFactorCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Invalid verification code" : "كود التحقق غير صحيح"),
          "error"
        );
        return;
      }
      localStorage.removeItem("khama_manual_logout");
      setTwoFactorStep(false);
      setTwoFactorCode("");
      await refreshUser();
      showToast(
        isEn ? "Signed in with 2FA successfully" : "تم التحقق والدخول بنجاح"
      );
      router.push("/admin");
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotFeedback(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      const data = (await res.json()) as {
        code?: string;
        sent?: boolean;
        error?: string;
      };
      if (res.status === 404 || data.code === "EMAIL_NOT_FOUND") {
        const msg = t("forgotEmailNotFound");
        setForgotFeedback({ tone: "error", message: msg });
        showToast(msg, "error");
        return;
      }
      if (!res.ok) {
        const msg =
          data.error ||
          (isEn ? "Could not send reset link" : "تعذر إرسال رابط الاستعادة");
        setForgotFeedback({ tone: "error", message: msg });
        showToast(msg, "error");
        return;
      }
      const successMsg = t("forgotResetSent");
      setForgotFeedback({ tone: "success", message: successMsg });
      showToast(successMsg);
    } catch {
      const errMsg = isEn ? "Connection error" : "حدث خطأ في الاتصال";
      setForgotFeedback({ tone: "error", message: errMsg });
      showToast(errMsg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: verifyEmailAddress,
          code: emailOtpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Invalid verification code" : "كود التحقق غير صحيح"),
          "error"
        );
        return;
      }

      if (data.requiresTwoFactor) {
        setEmailVerifyStep(false);
        setTwoFactorStep(true);
        showToast(
          isEn
            ? "Enter your 6-digit authenticator code"
            : "أدخل كود المصادقة الثنائية لإتمام الدخول",
          "info"
        );
        return;
      }

      localStorage.removeItem("khama_manual_logout");
      setShowSwitchAccount(false);
      resetAuthFormFields();
      await refreshUser();
      showToast(
        isEn
          ? "Email verified and account activated"
          : "تم تأكيد البريد الإلكتروني وتفعيل حسابك بنجاح"
      );
      router.push(
        data.user?.role === "ADMIN" && data.user?.hasVendorAccess
          ? "/"
          : data.user?.role === "ADMIN"
          ? "/admin"
          : data.user?.role === "VENDOR"
          ? "/vendor"
          : "/"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (!verifyEmailAddress || emailOtpCooldown > 0) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verifyEmailAddress, locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to resend code" : "تعذر إعادة إرسال الكود"),
          "error"
        );
        if (typeof data.retryAfterSeconds === "number") {
          setEmailOtpCooldown(data.retryAfterSeconds);
        }
        return;
      }
      setEmailOtpCooldown(data.cooldownSeconds ?? 60);
      showToast(
        isEn
          ? "A new verification code was sent to your email"
          : "تم إرسال كود تحقق جديد لبريدك الإلكتروني"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError("");
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(
          data.error ||
            (isEn ? "Unable to delete account" : "تعذر حذف الحساب حالياً")
        );
        return;
      }
      localStorage.removeItem("khama_cart");
      localStorage.removeItem("khama_fit_profile");
      localStorage.setItem("khama_manual_logout", "1");
      setDeleteModalOpen(false);
      setDeletePassword("");
      resetAuthFormFields();
      await refreshUser();
      showToast(
        isEn
          ? "Your account has been permanently deleted"
          : "تم حذف الحساب وإخفاء البيانات بنجاح"
      );
      router.push("/");
    } catch {
      setDeleteError(isEn ? "Connection error" : "حدث خطأ في الاتصال");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "register" && !acceptedTerms) {
      showToast(
        isEn
          ? "Please accept the Terms of Service and Privacy Policy first"
          : "يرجى الموافقة على الشروط والأحكام وسياسة الخصوصية أولاً",
        "error"
      );
      return;
    }
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { identifier, password }
          : {
              name,
              phone,
              email,
              password,
              shoppingPreference: regShoppingPref,
              locale,
              acceptedTerms,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (
        res.status === 403 &&
        data.code === "EMAIL_VERIFICATION_REQUIRED" &&
        typeof data.email === "string"
      ) {
        setVerifyEmailAddress(data.email);
        setEmailOtpCode("");
        setEmailOtpCooldown(0);
        setEmailVerifyStep(true);
        showToast(
          data.error ||
            (isEn
              ? "Please verify your email first"
              : "يرجى تأكيد بريدك الإلكتروني أولاً"),
          "info"
        );
        return;
      }

      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to complete request" : "تعذر إتمام العملية"),
          "error"
        );
        return;
      }

      if (data.requiresEmailVerification && typeof data.email === "string") {
        setVerifyEmailAddress(data.email);
        setEmailOtpCode("");
        setEmailOtpCooldown(data.cooldownSeconds ?? 60);
        setEmailVerifyStep(true);
        showToast(
          isEn
            ? "Check your email for the 6-digit verification code"
            : "تم إرسال كود التحقق المكون من 6 أرقام إلى بريدك الإلكتروني",
          "info"
        );
        return;
      }

      if (data.requiresTwoFactor) {
        setTwoFactorStep(true);
        showToast(
          isEn
            ? "Enter your 6-digit authenticator code"
            : "أدخل كود المصادقة الثنائية لإتمام الدخول",
          "info"
        );
        return;
      }

      localStorage.removeItem("khama_manual_logout");
      setShowSwitchAccount(false);
      resetAuthFormFields();
      await refreshUser();
      showToast(
        mode === "login"
          ? isEn
            ? "Signed in successfully"
            : "تم تسجيل الدخول بنجاح"
          : isEn
          ? "Account created successfully"
          : "تم إنشاء حسابك بنجاح"
      );
      router.push(
        data.user?.role === "ADMIN" && data.user?.hasVendorAccess
          ? "/"
          : data.user?.role === "ADMIN"
          ? "/admin"
          : data.user?.role === "VENDOR"
          ? "/vendor"
          : "/"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  const roleLabel = (role: string, hasVendorAccess?: boolean) => {
    if (role === "ADMIN" && hasVendorAccess) {
      return isEn ? "Admin + Store + Buyer" : "إدارة + متجر + مشتري";
    }
    if (!isEn) {
      if (role === "ADMIN") return "إدارة";
      if (role === "VENDOR") return "تاجر";
      return "مشتري";
    }
    return role;
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-8 space-y-6 shadow-sm">
        {oauthError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-2.5 text-xs font-bold text-red-700">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              {oauthError === "admin_password_required"
                ? isEn
                  ? "Admin accounts without active 2FA must sign in with email and password."
                  : "حسابات الإدارة التي لم تفعّل المصادقة الثنائية يجب دخولها بالبريد وكلمة المرور."
                : oauthError === "account_disabled"
                ? isEn
                  ? "This account is currently disabled."
                  : "هذا الحساب موقوف حالياً."
                : isEn
                ? "Google sign-in could not be completed. Please try again."
                : "تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى."}
            </span>
          </div>
        )}

        {(isResetDone || isActivatedDone) && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2.5 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {isActivatedDone
                ? isEn
                  ? "Your vendor account is activated! Sign in with your new password."
                  : "تم تفعيل حساب متجرك بنجاح! سجل الدخول الآن بكلمة المرور الجديدة."
                : isEn
                ? "Password reset successful! Sign in with your new password."
                : "تم تحديث كلمة المرور بنجاح! يمكنك تسجيل الدخول الآن."}
            </span>
          </div>
        )}

        {twoFactorStep ? (
          <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6 text-[#A45A45]" />
              </div>
              <h2 className="text-lg font-extrabold text-[#141414]">
                {isEn
                  ? "Two-Factor Verification"
                  : "التحقق من المصادقة الثنائية"}
              </h2>
              <p className="text-xs text-stone-500">
                {isEn
                  ? "Enter the 6-digit code from your authenticator app or a single-use backup code."
                  : "أدخل الكود السداسي من تطبيق المصادقة أو أحد رموز الاسترداد."}
              </p>
            </div>

            <input
              suppressHydrationWarning
              type="text"
              required
              dir="ltr"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-center text-base font-mono font-extrabold tracking-widest focus:outline-none focus:border-[#141414]"
            />

            <button
              suppressHydrationWarning
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition cursor-pointer"
            >
              {loading
                ? isEn
                  ? "Verifying..."
                  : "جاري التحقق..."
                : isEn
                ? "Verify & Sign In"
                : "تأكيد الدخول"}
            </button>

            <button
              suppressHydrationWarning
              type="button"
              onClick={() => {
                setTwoFactorStep(false);
                setTwoFactorCode("");
              }}
              className="w-full text-xs font-bold text-stone-500 hover:text-[#141414] cursor-pointer"
            >
              {isEn ? "Back to Email & Password" : "العودة لإدخال البريد وكلمة المرور"}
            </button>
          </form>
        ) : authLoading && !user ? (
          <div className="space-y-4 py-2 animate-pulse">
            <div className="h-24 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6]" />
            <div className="grid grid-cols-3 gap-2.5">
              <div className="h-20 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6]" />
              <div className="h-20 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6]" />
              <div className="h-20 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6]" />
            </div>
            <div className="h-11 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]" />
          </div>
        ) : (
          <>
            {user && (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center shrink-0">
                      <UserIcon className="w-5 h-5 text-[#A45A45]" />
                    </div>
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-stone-500">
                        {isEn ? "My Account" : "حسابي"}
                      </p>
                      {editingName ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const trimmed = nameDraft.trim();
                            if (trimmed.length < 2) {
                              showToast(
                                isEn
                                  ? "Name must be at least 2 characters"
                                  : "الاسم يجب أن لا يقل عن حرفين",
                                "error"
                              );
                              return;
                            }
                            setNameSaving(true);
                            try {
                              const res = await fetch("/api/auth/profile", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ name: trimmed }),
                              });
                              const data = await res.json();
                              if (!res.ok) {
                                showToast(
                                  data.error ||
                                    (isEn
                                      ? "Failed to update name"
                                      : "تعذر تحديث الاسم"),
                                  "error"
                                );
                                return;
                              }
                              await refreshUser();
                              setEditingName(false);
                              showToast(
                                isEn ? "Name updated" : "تم تحديث الاسم",
                                "success"
                              );
                            } finally {
                              setNameSaving(false);
                            }
                          }}
                          className="flex flex-wrap items-center gap-1.5 pt-0.5"
                        >
                          <input
                            suppressHydrationWarning
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            maxLength={80}
                            className="rounded-lg border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-1 text-xs font-bold text-[#141414] focus:outline-none focus:border-[#141414] w-40 sm:w-48"
                          />
                          <button
                            suppressHydrationWarning
                            type="submit"
                            disabled={nameSaving}
                            className="px-2.5 py-1 rounded-lg bg-[#141414] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {nameSaving
                              ? isEn
                                ? "Saving..."
                                : "حفظ..."
                              : isEn
                              ? "Save"
                              : "حفظ"}
                          </button>
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="px-2 py-1 rounded-lg border border-[#E6E0D6] text-[11px] font-bold text-stone-600 cursor-pointer"
                          >
                            {isEn ? "Cancel" : "إلغاء"}
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h1 className="text-base sm:text-lg font-extrabold text-[#141414] leading-tight truncate">
                            {user.name}
                          </h1>
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => {
                              setNameDraft(user.name);
                              setEditingName(true);
                            }}
                            className="text-[11px] font-bold text-[#A45A45] hover:underline shrink-0 cursor-pointer"
                          >
                            {isEn ? "Edit" : "تعديل"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-[11px] font-extrabold text-stone-700 shrink-0">
                    {roleLabel(user.role, user.hasVendorAccess)}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-3 text-xs">
                  {user.email && !user.email.endsWith("@phone.mersal.eg") && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-stone-500 font-semibold">
                        {isEn ? "Email" : "البريد الإلكتروني"}
                      </span>
                      <span dir="ltr" className="font-bold text-[#141414] truncate">
                        {user.email}
                      </span>
                    </div>
                  )}

                  {user.vendor && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-stone-500 font-semibold">
                        {isEn ? "Store" : "المتجر"}
                      </span>
                      <span className="font-bold text-[#A45A45]">
                        {localize(user.vendor.storeName, user.vendor.storeNameEn)}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E6E0D6]/70">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      <span dir="ltr" className="font-bold text-[#141414]">
                        {user.phone && user.phone.trim().length > 0
                          ? user.phone
                          : isEn
                          ? "No mobile added"
                          : "لا يوجد رقم مضاف"}
                      </span>
                    </div>

                    {user.phoneVerifiedAt ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{isEn ? "Verified ✓" : "موثّق ✓"}</span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-[10px] font-bold text-stone-600">
                          {isEn ? "Unverified" : "غير موثّق"}
                        </span>
                        <button
                          suppressHydrationWarning
                          type="button"
                          onClick={openVerifyPhone}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-extrabold text-amber-800 hover:border-amber-400 transition cursor-pointer"
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>
                            {showPhoneVerify
                              ? isEn
                                ? "Hide Verification"
                                : "إخفاء التوثيق"
                              : isEn
                              ? "Verify Mobile Number"
                              : "تأكيد رقم الموبايل"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {showPhoneVerify && !user.phoneVerifiedAt && (
                    <div className="pt-3 border-t border-[#E6E0D6] space-y-2.5">
                      {!verifyOtpSentTo ? (
                        <form
                          onSubmit={handleRequestVerifyPhoneOtp}
                          className="space-y-2.5"
                        >
                          <p className="text-[11px] text-stone-500">
                            {isEn
                              ? "Verify your Egyptian mobile number to speed up Cash on Delivery checkout."
                              : "وثّق رقم موبايلك المصري الآن لتسهيل تأكيد طلبات الدفع عند الاستلام."}
                          </p>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              suppressHydrationWarning
                              type="tel"
                              required
                              dir="ltr"
                              value={verifyPhoneInput}
                              onChange={(e) => setVerifyPhoneInput(e.target.value)}
                              placeholder="01012345678"
                              className="flex-1 rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs text-start focus:outline-none focus:border-[#141414]"
                            />
                            <button
                              suppressHydrationWarning
                              type="submit"
                              disabled={verifyOtpLoading || verifyOtpCooldown > 0}
                              className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              {verifyOtpCooldown > 0
                                ? isEn
                                  ? `Wait ${verifyOtpCooldown}s`
                                  : `انتظر ${verifyOtpCooldown} ث`
                                : verifyOtpLoading
                                ? isEn
                                  ? "Sending..."
                                  : "جاري الإرسال..."
                                : isEn
                                ? "Send Code"
                                : "إرسال الكود"}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <form
                          onSubmit={handleConfirmVerifyPhoneOtp}
                          className="space-y-2.5"
                        >
                          <p className="text-[11px] text-stone-600">
                            {isEn
                              ? "Enter the 6-digit code sent to "
                              : "أدخل الكود المرسل إلى "}
                            <span dir="ltr" className="font-bold text-[#141414]">
                              {verifyOtpSentTo}
                            </span>
                          </p>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              suppressHydrationWarning
                              type="text"
                              required
                              dir="ltr"
                              inputMode="numeric"
                              maxLength={6}
                              value={verifyOtpCode}
                              onChange={(e) => setVerifyOtpCode(e.target.value)}
                              placeholder="123456"
                              className="flex-1 rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-center font-mono font-extrabold tracking-widest text-xs focus:outline-none focus:border-[#141414]"
                            />
                            <button
                              suppressHydrationWarning
                              type="submit"
                              disabled={verifyOtpLoading}
                              className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              {verifyOtpLoading
                                ? isEn
                                  ? "Confirming..."
                                  : "جاري التأكيد..."
                                : isEn
                                ? "Confirm"
                                : "تأكيد"}
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <button
                              suppressHydrationWarning
                              type="button"
                              onClick={() => {
                                setVerifyOtpSentTo("");
                                setVerifyOtpCode("");
                              }}
                              className="font-bold text-stone-500 hover:text-[#141414] cursor-pointer"
                            >
                              {isEn ? "Change number" : "تغيير الرقم"}
                            </button>
                            <button
                              suppressHydrationWarning
                              type="button"
                              disabled={verifyOtpLoading || verifyOtpCooldown > 0}
                              onClick={handleRequestVerifyPhoneOtp}
                              className="font-bold text-[#A45A45] disabled:opacity-50 hover:underline cursor-pointer"
                            >
                              {verifyOtpCooldown > 0
                                ? isEn
                                  ? `Resend in ${verifyOtpCooldown}s`
                                  : `إعادة الإرسال (${verifyOtpCooldown}ث)`
                                : isEn
                                ? "Resend code"
                                : "إعادة إرسال الكود"}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E0D6]/70">
                    <span className="text-stone-500 font-semibold">
                      {isEn ? "Shopping Preference" : "تفضيل التسوق"}
                    </span>
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-white border border-[#E6E0D6]">
                      {GENDER_PREFERENCES.map((pref) => {
                        const active = genderPreference === pref;
                        return (
                          <button
                            suppressHydrationWarning
                            key={pref}
                            type="button"
                            onClick={() => void setGenderPreference(pref)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                              active
                                ? "bg-[#141414] text-white"
                                : "text-stone-600 hover:text-[#141414]"
                            }`}
                          >
                            {getGenderPreferenceLabel(pref, locale)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <Link
                    href="/orders"
                    className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] p-3 text-center space-y-1.5 transition"
                  >
                    <Package className="w-4 h-4 text-[#A45A45] mx-auto" />
                    <p className="text-xs font-extrabold text-[#141414]">
                      {isEn ? "My Orders" : "طلباتي"}
                    </p>
                  </Link>
                  <Link
                    href="/wishlist"
                    className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] p-3 text-center space-y-1.5 transition"
                  >
                    <Heart className="w-4 h-4 text-[#A45A45] mx-auto" />
                    <p className="text-xs font-extrabold text-[#141414]">
                      {wishlistIds.length > 0
                        ? isEn
                          ? `Wishlist (${wishlistIds.length})`
                          : `المفضلة (${wishlistIds.length})`
                        : isEn
                        ? "Wishlist"
                        : "المفضلة"}
                    </p>
                  </Link>
                  <Link
                    href="/cart"
                    className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] p-3 text-center space-y-1.5 transition"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#A45A45] mx-auto" />
                    <p className="text-xs font-extrabold text-[#141414]">
                      {cartCount > 0
                        ? isEn
                          ? `Bag (${cartCount})`
                          : `الحقيبة (${cartCount})`
                        : isEn
                        ? "Bag"
                        : "الحقيبة"}
                    </p>
                  </Link>
                </div>

                {(user.role === "VENDOR" || user.hasVendorAccess) && (
                  <Link
                    href="/vendor"
                    className="w-full py-3 px-4 rounded-2xl bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition flex items-center justify-center gap-2"
                  >
                    <Store className="w-4 h-4" />
                    <span>{isEn ? "Open Vendor Dashboard" : "فتح لوحة التاجر"}</span>
                  </Link>
                )}

                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="w-full py-3 px-4 rounded-2xl bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isEn ? "Open Admin Dashboard" : "فتح لوحة الإدارة"}</span>
                  </Link>
                )}

                <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setShowPasswordForm((prev) => !prev)}
                      className="px-3 py-1.5 rounded-full border border-stone-300 bg-white text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>
                        {user.mustSetPassword
                          ? isEn
                            ? "Set Password"
                            : "تعيين كلمة مرور"
                          : isEn
                          ? "Change Password"
                          : "تغيير كلمة المرور"}
                      </span>
                    </button>

                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={securityLoading}
                      onClick={handleLogoutAll}
                      className="px-3 py-1.5 rounded-full border border-stone-300 bg-white text-xs font-bold hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isEn ? "Sign Out All" : "إنهاء كل الجلسات"}</span>
                    </button>

                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={handleSignOut}
                      className="px-3.5 py-1.5 rounded-full border border-stone-300 bg-white text-xs font-bold hover:bg-red-50 hover:text-red-700 hover:border-red-200 inline-flex items-center gap-1.5 cursor-pointer ms-auto"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isEn ? "Sign out" : "خروج"}</span>
                    </button>
                  </div>

                  {showPasswordForm &&
                    (user.mustSetPassword ? (
                      <div className="pt-3 border-t border-[#E6E0D6] space-y-2.5 text-xs">
                        <p className="text-stone-600">
                          {passwordSetupSent
                            ? isEn
                              ? "We sent a password setup link to your email address."
                              : "تم إرسال رابط تعيين كلمة المرور إلى بريدك الإلكتروني."
                            : isEn
                            ? "Your account uses quick sign-in and has no password yet. Send a setup link to your email to create one."
                            : "حسابك مسجل بالدخول السريع بدون كلمة مرور بعد. أرسل رابط التعيين لبريدك الإلكتروني لإنشاء كلمة مرور."}
                        </p>
                        <button
                          suppressHydrationWarning
                          type="button"
                          disabled={securityLoading || passwordSetupSent}
                          onClick={handleSendPasswordSetupEmail}
                          className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] disabled:opacity-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>
                            {securityLoading
                              ? isEn
                                ? "Sending..."
                                : "جاري الإرسال..."
                              : passwordSetupSent
                              ? isEn
                                ? "Link Sent"
                                : "تم الإرسال"
                              : isEn
                              ? "Send Password Setup Link"
                              : "إرسال رابط تعيين كلمة المرور"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleChangePassword}
                        className="pt-3 border-t border-[#E6E0D6] space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <PasswordInput
                            isEn={isEn}
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder={
                              isEn ? "Current password" : "كلمة المرور الحالية"
                            }
                            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
                          />
                          <PasswordInput
                            isEn={isEn}
                            required
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder={
                              isEn
                                ? "New (8+ chars, letter & digit)"
                                : "الجديدة (8+ أحرف وحرف ورقم)"
                            }
                            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            suppressHydrationWarning
                            type="submit"
                            disabled={securityLoading}
                            className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] transition cursor-pointer"
                          >
                            {securityLoading
                              ? isEn
                                ? "Updating..."
                                : "جاري التحديث..."
                              : isEn
                              ? "Save New Password"
                              : "حفظ كلمة المرور الجديدة"}
                          </button>

                          {user.email && !user.email.endsWith("@phone.mersal.eg") && (
                            <button
                              suppressHydrationWarning
                              type="button"
                              disabled={securityLoading || passwordSetupSent}
                              onClick={handleSendPasswordSetupEmail}
                              className="text-[11px] font-bold text-[#A45A45] hover:underline disabled:opacity-50 cursor-pointer"
                            >
                              {passwordSetupSent
                                ? isEn
                                  ? "Reset link sent to email"
                                  : "تم إرسال رابط التعيين للبريد"
                                : isEn
                                ? "Signed in via Google? Email a password link"
                                : "دخلت بـ Google؟ أرسل رابط تعيين كلمة مرور"}
                            </button>
                          )}
                        </div>
                      </form>
                    ))}
                </div>

                {user.role !== "ADMIN" && (
                  <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-red-700">
                        {isEn ? "Danger Zone · Delete Account" : "منطقة الخطر · حذف الحساب"}
                      </p>
                      <p className="text-[11px] text-stone-600">
                        {isEn
                          ? "Permanently anonymize your personal data once all active orders are completed or cancelled."
                          : "إخفاء بياناتك الشخصية نهائياً بعد انتهاء أو إلغاء جميع الطلبات الجارية."}
                      </p>
                    </div>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => {
                        setDeletePassword("");
                        setDeleteError("");
                        setDeleteModalOpen(true);
                      }}
                      className="px-3.5 py-2 rounded-full border border-red-300 bg-white text-red-700 hover:bg-red-600 hover:text-white text-xs font-extrabold transition inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isEn ? "Delete Account" : "حذف الحساب"}</span>
                    </button>
                  </div>
                )}

                {!showSwitchAccount && (
                  <div className="pt-1 text-center">
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setShowSwitchAccount(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-[#141414] transition cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>
                        {isEn
                          ? "Sign in with another account"
                          : "تسجيل الدخول بحساب آخر"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {(!user || showSwitchAccount) && (
              <div
                className={
                  user
                    ? "pt-5 border-t border-[#E6E0D6] space-y-5"
                    : "space-y-6"
                }
              >
                {user ? (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-extrabold text-[#141414]">
                        {isEn
                          ? "Switch to Another Account"
                          : "تسجيل الدخول بحساب آخر"}
                      </h2>
                      <p className="text-[11px] text-stone-500">
                        {isEn
                          ? "Signing in below will replace your current session."
                          : "تسجيل الدخول أدناه سيستبدل جلستك الحالية."}
                      </p>
                    </div>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setShowSwitchAccount(false)}
                      className="px-3 py-1 rounded-full border border-stone-300 text-[11px] font-bold text-stone-600 hover:border-[#141414] cursor-pointer shrink-0"
                    >
                      {isEn ? "Close" : "إغلاق"}
                    </button>
                  </div>
                ) : (
                  <div className="text-center space-y-1.5">
                    <MersalLogoMark className="w-10 h-10 mx-auto mb-1" />
                    <h1 className="text-lg font-extrabold text-[#141414]">
                      {isEn ? "Welcome to MERSAL" : "أهلاً بك في مرسال"}
                    </h1>
                    <p className="text-xs text-stone-500">
                      {isEn
                        ? "Sign in or create a buyer account in seconds"
                        : "سجل دخولك أو أنشئ حسابك لمتابعة طلباتك ومفضلتك"}
                    </p>
                  </div>
                )}

            {emailVerifyStep ? (
              <form onSubmit={handleVerifyEmailOtp} className="space-y-4">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-center mx-auto">
                    <Mail className="w-6 h-6 text-[#A45A45]" />
                  </div>
                  <h2 className="text-lg font-extrabold text-[#141414]">
                    {isEn
                      ? "Verify Your Email Address"
                      : "تأكيد البريد الإلكتروني"}
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    {isEn
                      ? "Enter the 6-digit verification code sent to "
                      : "أدخل كود التحقق المكون من 6 أرقام المرسل إلى "}
                    <strong dir="ltr" className="text-[#141414]">
                      {verifyEmailAddress}
                    </strong>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "6-Digit Verification Code" : "كود التحقق السداسي"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    dir="ltr"
                    value={emailOtpCode}
                    onChange={(e) =>
                      setEmailOtpCode(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="123456"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-center text-base font-mono font-extrabold tracking-widest focus:outline-none focus:border-[#141414]"
                  />
                </div>

                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={loading || emailOtpCode.length !== 6}
                  className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
                >
                  {loading
                    ? isEn
                      ? "Verifying..."
                      : "جاري التأكيد..."
                    : isEn
                    ? "Verify Email"
                    : "تأكيد الحساب"}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={loading || emailOtpCooldown > 0}
                    onClick={handleResendEmailOtp}
                    className="font-bold text-[#A45A45] disabled:opacity-50 hover:underline cursor-pointer"
                  >
                    {emailOtpCooldown > 0
                      ? isEn
                        ? `Resend code (${emailOtpCooldown}s)`
                        : `إعادة إرسال الكود (${emailOtpCooldown}ث)`
                      : isEn
                      ? "Resend Code"
                      : "إعادة إرسال الكود"}
                  </button>

                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      setEmailVerifyStep(false);
                      setEmailOtpCode("");
                    }}
                    className="font-bold text-stone-500 hover:text-[#141414] cursor-pointer"
                  >
                    {isEn ? "Back" : "العودة"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setForgotFeedback(null);
                    }}
                    className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                      mode === "login" || mode === "forgot"
                        ? "bg-[#141414] text-white"
                        : "text-stone-600"
                    }`}
                  >
                    {isEn ? "Sign In" : "تسجيل الدخول"}
                  </button>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setForgotFeedback(null);
                    }}
                    className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                      mode === "register"
                        ? "bg-[#141414] text-white"
                        : "text-stone-600"
                    }`}
                  >
                    {isEn ? "Create Account" : "حساب جديد"}
                  </button>
                </div>

                {mode === "forgot" ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-extrabold text-[#141414]">
                    {isEn ? "Reset Your Password" : "استعادة كلمة المرور"}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {isEn
                      ? "Enter your email address and we will send you a one-time password reset link."
                      : "أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور صالح لـ 30 دقيقة."}
                  </p>
                </div>

                {forgotFeedback && (
                  <div
                    role="alert"
                    className={`rounded-2xl p-4 text-xs font-bold border ${
                      forgotFeedback.tone === "success"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-red-50 border-red-200 text-red-700"
                    }`}
                  >
                    {forgotFeedback.message}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Email Address" : "البريد الإلكتروني"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (forgotFeedback) setForgotFeedback(null);
                    }}
                    placeholder="customer@khama.eg"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
                  />
                </div>

                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {loading
                      ? isEn
                        ? "Sending..."
                        : "جاري الإرسال..."
                      : isEn
                      ? "Send Reset Link"
                      : "إرسال رابط الاستعادة"}
                  </span>
                </button>

                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setForgotFeedback(null);
                  }}
                  className="w-full text-xs font-bold text-stone-500 hover:text-[#141414] cursor-pointer"
                >
                  {isEn ? "Back to Sign In" : "العودة لتسجيل الدخول"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn ? "Full Name" : "الاسم الكامل"}
                      </label>
                      <input
                        suppressHydrationWarning
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn ? "Mobile Number" : "رقم الموبايل"}
                      </label>
                      <input
                        suppressHydrationWarning
                        type="tel"
                        required
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-stone-600 block">
                        {isEn
                          ? "What do you shop for most? (Optional)"
                          : "بتحب تشوف إيه أكتر؟ (اختياري)"}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]">
                        {GENDER_PREFERENCES.map((pref) => (
                          <button
                            suppressHydrationWarning
                            key={pref}
                            type="button"
                            onClick={() => setRegShoppingPref(pref)}
                            className={`py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                              regShoppingPref === pref
                                ? "bg-[#141414] text-white"
                                : "text-stone-600 hover:text-[#141414]"
                            }`}
                          >
                            {getGenderPreferenceLabel(pref, locale)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {mode === "login" ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn
                        ? "Email or Mobile Number"
                        : "البريد الإلكتروني أو رقم الموبايل"}
                    </label>
                    <input
                      suppressHydrationWarning
                      type="text"
                      autoComplete="username"
                      required
                      dir="ltr"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="010XXXXXXXX / name@example.com"
                      className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn ? "Email Address" : "البريد الإلكتروني"}
                    </label>
                    <input
                      suppressHydrationWarning
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="customer@khama.eg"
                      className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn ? "Password" : "كلمة المرور"}
                    </label>
                    {mode === "login" && (
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => {
                          setMode("forgot");
                          setForgotFeedback(null);
                        }}
                        className="text-xs font-bold text-[#A45A45] hover:underline cursor-pointer"
                      >
                        {isEn ? "Forgot password?" : "نسيت كلمة المرور؟"}
                      </button>
                    )}
                  </div>
                  <PasswordInput
                    key={mode}
                    isEn={isEn}
                    required
                    minLength={mode === "register" ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
                  />
                </div>

                {mode === "register" && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5">
                    <input
                      suppressHydrationWarning
                      id="register-accept-terms"
                      type="checkbox"
                      required
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#141414] cursor-pointer shrink-0"
                    />
                    <label
                      htmlFor="register-accept-terms"
                      className="text-xs font-semibold text-[#141414] leading-relaxed cursor-pointer"
                    >
                      {isEn ? (
                        <>
                          I agree to the{" "}
                          <Link
                            href="/terms"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-extrabold text-[#A45A45] underline hover:opacity-80"
                          >
                            Terms of Service
                          </Link>{" "}
                          and{" "}
                          <Link
                            href="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-extrabold text-[#A45A45] underline hover:opacity-80"
                          >
                            Privacy Policy
                          </Link>
                          .
                        </>
                      ) : (
                        <>
                          أوافق على{" "}
                          <Link
                            href="/terms"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-extrabold text-[#A45A45] underline hover:opacity-80"
                          >
                            الشروط والأحكام
                          </Link>{" "}
                          و{" "}
                          <Link
                            href="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-extrabold text-[#A45A45] underline hover:opacity-80"
                          >
                            سياسة الخصوصية
                          </Link>
                          .
                        </>
                      )}
                    </label>
                  </div>
                )}

                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {mode === "login" ? (
                    <LogIn className="w-4 h-4" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>
                    {loading
                      ? isEn
                        ? "Processing..."
                        : "جاري التنفيذ..."
                      : mode === "login"
                      ? isEn
                        ? "Sign In"
                        : "دخول"
                      : isEn
                      ? "Create Account"
                      : "إنشاء حساب"}
                  </span>
                </button>
              </form>
                )}
              </>
            )}

            {googleOAuthEnabled && !emailVerifyStep && (
              <div className="pt-2 space-y-3">
                <div className="relative flex items-center justify-center text-[11px] text-stone-400">
                  <span className="h-px flex-1 bg-stone-200" />
                  <span className="px-3 font-bold">
                    {isEn ? "or" : "أو"}
                  </span>
                  <span className="h-px flex-1 bg-stone-200" />
                </div>
                <a
                  href="/api/auth/google?returnTo=%2F"
                  className="w-full py-3 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-extrabold text-[#141414] transition flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6-2.19-6.985-5.14H1.01v3.14C3.02 21.17 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.015 14.03a7.18 7.18 0 0 1 0-4.06V6.83H1.01a12 12 0 0 0 0 10.34l4.005-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.075 1.19 15.295 0 12 0 7.21 0 3.02 2.83 1.01 6.83l4.005 3.14C6 7.02 8.75 4.83 12 4.83Z"
                    />
                  </svg>
                  <span>
                    {isEn ? "Continue with Google" : "المتابعة بحساب Google"}
                  </span>
                </a>
              </div>
            )}

                {demoSwitchEnabled && (
                  <div className="pt-4 border-t border-stone-100 text-[11px] text-stone-500 space-y-1">
                    <p className="font-bold text-stone-700">
                      {isEn
                        ? "Demo accounts (Password: khama123):"
                        : "حسابات تجريبية (كلمة المرور: khama123):"}
                    </p>
                    <p>
                      {isEn ? "Customer: " : "مشتري: "}
                      <span dir="ltr">customer@khama.eg</span> ·{" "}
                      {isEn ? "Admin: " : "إدارة: "}
                      <span dir="ltr">admin@khama.eg</span>
                    </p>
                    <p>
                      {isEn ? "Vendors: " : "تاجر: "}
                      <span dir="ltr">cairo-street@khama.eg</span> ·{" "}
                      <span dir="ltr">nile-basics@khama.eg</span>
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#E6E0D6] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="delete-account-modal-title"
                  className="text-base font-extrabold text-red-700 flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isEn ? "Confirm Account Deletion" : "تأكيد حذف الحساب"}
                  </span>
                </h2>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {isEn
                    ? "This action cannot be undone. Your account will be closed, personal details anonymized, and active sessions revoked."
                    : "هذا الإجراء نهائي ولا يمكن التراجع عنه. سيتم إغلاق الحساب وإخفاء بياناتك الشخصية وإنهاء جميع الجلسات."}
                </p>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                disabled={deletingAccount}
                aria-label={isEn ? "Close" : "إغلاق"}
                onClick={() => setDeleteModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {user?.mustSetPassword ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-900">
                {isEn
                  ? "Since you signed in with Google without a password, please use 'Set Password' in your Security section first before deleting your account."
                  : "بما أنك مسجّل عبر Google بدون كلمة مرور، يرجى استخدام «تعيين كلمة مرور» أولاً قبل حذف الحساب."}
              </div>
            ) : (
              <form onSubmit={handleDeleteAccount} className="space-y-3">
                {deleteError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700">
                    {deleteError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 block">
                    {isEn
                      ? "Enter your current password to confirm"
                      : "أدخل كلمة المرور الحالية للتأكيد"}
                  </label>
                  <PasswordInput
                    isEn={isEn}
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2.5 text-sm focus:outline-none focus:border-red-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => setDeleteModalOpen(false)}
                    className="px-4 py-2 rounded-full border border-[#E6E0D6] text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    {isEn ? "Cancel" : "إلغاء"}
                  </button>
                  <button
                    suppressHydrationWarning
                    type="submit"
                    disabled={deletingAccount}
                    className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold disabled:opacity-50 transition cursor-pointer"
                  >
                    {deletingAccount
                      ? isEn
                        ? "Deleting..."
                        : "جاري الحذف..."
                      : isEn
                      ? "Permanently Delete"
                      : "حذف نهائي"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg mx-auto px-4 py-12">
          <div className="h-72 rounded-3xl bg-white border border-[#E6E0D6] animate-pulse" />
        </div>
      }
    >
      <AuthPageInner />
    </Suspense>
  );
}
