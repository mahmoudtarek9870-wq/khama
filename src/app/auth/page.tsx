"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, UserPlus } from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";

export default function AuthPage() {
  const router = useRouter();
  const { user, refreshUser, logout, showToast } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const [mode, setMode] = useState<"login" | "register">("login");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, phone, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to complete request" : "تعذر إتمام العملية"),
          "error"
        );
        return;
      }

      localStorage.removeItem("khama_manual_logout");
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
        data.user?.role === "ADMIN"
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

  const roleLabel = (role: string) => {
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
        {user && (
          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 flex items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-sm text-[#141414]">
                {isEn ? `Signed in as: ${user.name}` : `مسجل حالياً: ${user.name}`}
              </p>
              <p className="text-stone-500">
                <span dir="ltr">{user.email}</span> · {roleLabel(user.role)}
              </p>
            </div>
            <button
              suppressHydrationWarning
              type="button"
              onClick={logout}
              className="px-3.5 py-2 rounded-full border border-stone-300 text-xs font-bold hover:bg-red-50 hover:text-red-700 hover:border-red-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isEn ? "Sign out" : "خروج"}</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setMode("login")}
            className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              mode === "login" ? "bg-[#141414] text-white" : "text-stone-600"
            }`}
          >
            {isEn ? "Sign In" : "تسجيل الدخول"}
          </button>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setMode("register")}
            className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              mode === "register" ? "bg-[#141414] text-white" : "text-stone-600"
            }`}
          >
            {isEn ? "Create Customer Account" : "حساب مشتري جديد"}
          </button>
        </div>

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
            </>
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
              onChange={(e) => setEmail(e.target.value)}
              placeholder="customer@khama.eg"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn ? "Password" : "كلمة المرور"}
            </label>
            <input
              suppressHydrationWarning
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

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
      </div>
    </div>
  );
}
