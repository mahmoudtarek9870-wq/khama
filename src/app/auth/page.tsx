"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, UserPlus } from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";

export default function AuthPage() {
  const router = useRouter();
  const { user, refreshUser, logout, showToast } = useAuthCart();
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
        showToast(data.error || "تعذر إتمام العملية", "error");
        return;
      }

      localStorage.removeItem("khama_manual_logout");
      await refreshUser();
      showToast(
        mode === "login" ? "تم تسجيل الدخول بنجاح" : "تم إنشاء حسابك بنجاح"
      );
      router.push(
        data.user?.role === "ADMIN"
          ? "/admin"
          : data.user?.role === "VENDOR"
          ? "/vendor"
          : "/"
      );
    } catch {
      showToast("حدث خطأ في الاتصال", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-8 space-y-6 shadow-sm">
        {user && (
          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 flex items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-sm text-[#141414]">
                مسجل حالياً: {user.name}
              </p>
              <p className="text-stone-500">
                {user.email} · {user.role}
              </p>
            </div>
            <button suppressHydrationWarning
              type="button"
              onClick={logout}
              className="px-3.5 py-2 rounded-full border border-stone-300 text-xs font-bold hover:bg-red-50 hover:text-red-700 hover:border-red-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]">
          <button suppressHydrationWarning
            type="button"
            onClick={() => setMode("login")}
            className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              mode === "login" ? "bg-[#141414] text-white" : "text-stone-600"
            }`}
          >
            تسجيل الدخول
          </button>
          <button suppressHydrationWarning
            type="button"
            onClick={() => setMode("register")}
            className={`py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              mode === "register" ? "bg-[#141414] text-white" : "text-stone-600"
            }`}
          >
            حساب مشتري جديد
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  الاسم الكامل
                </label>
                <input suppressHydrationWarning
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  رقم الموبايل
                </label>
                <input suppressHydrationWarning
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              البريد الإلكتروني
            </label>
            <input suppressHydrationWarning
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="customer@khama.eg"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              كلمة المرور
            </label>
            <input suppressHydrationWarning
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <button suppressHydrationWarning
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
                ? "جاري التنفيذ..."
                : mode === "login"
                ? "دخول"
                : "إنشاء حساب"}
            </span>
          </button>
        </form>

        <div className="pt-4 border-t border-stone-100 text-[11px] text-stone-500 space-y-1">
          <p className="font-bold text-stone-700">حسابات تجريبية (كلمة المرور: khama123):</p>
          <p>مشتري: customer@khama.eg · إدارة: admin@khama.eg</p>
          <p>تاجر: cairo-street@khama.eg / nile-basics@khama.eg</p>
        </div>
      </div>
    </div>
  );
}
