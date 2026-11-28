"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sparkles, Store } from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";

export default function SellWithUsPage() {
  const router = useRouter();
  const { showToast, switchDemoRole } = useAuthCart();

  const [storeName, setStoreName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [bio, setBio] = useState("");
  const [returnPolicy, setReturnPolicy] = useState(
    "استبدال أو استرجاع مجاني خلال 14 يوم من الاستلام مع وجود التاج الأصلي."
  );
  const [submitting, setSubmitting] = useState(false);
  const [submittedVendor, setSubmittedVendor] = useState<{
    storeName: string;
    slug: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/vendors/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          ownerName: ownerName || undefined,
          email: email || undefined,
          phone,
          socialHandle,
          bio,
          returnPolicy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "تعذر إرسال الطلب", "error");
        return;
      }

      setSubmittedVendor(data.vendor);
      showToast("تم إرسال طلب انضمام براندك بنجاح!");
    } catch {
      showToast("حدث خطأ أثناء إرسال الطلب", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <div className="rounded-3xl bg-[#141414] text-[#FAF8F5] p-8 sm:p-12 space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-bold text-[#D99B52]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>شراكة البراندات المصرية · KHAMA PARTNERS</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold">
          انضم كبراند على منصة خامة
        </h1>
        <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
          قدّم طلب تسجيل براندك المحلي ليتم مراجعته من فريق خامة. بعد الموافقة
          تحصل فوراً على صفحة براند مستقلة ولوحة تحكم لإدارة المخزون، الطلبات،
          وأكواد الخصم.
        </p>
      </div>

      {submittedVendor ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-8 sm:p-12 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
          <h2 className="text-2xl font-extrabold">
            تم استلام طلب براند &ldquo;{submittedVendor.storeName}&rdquo;
          </h2>
          <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
            الطلب مسجل الآن بحالة <strong>قيد المراجعة (PENDING)</strong> في
            قاعدة البيانات. يمكنك الانتقال إلى لوحة الإدارة عبر مبدّل الأدوار
            لاعتماده فوراً!
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button suppressHydrationWarning
              type="button"
              onClick={async () => {
                await switchDemoRole("ADMIN");
                router.push("/admin");
              }}
              className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-[#A45A45] transition cursor-pointer"
            >
              معاينة واعتماد الطلب من لوحة الإدارة
            </button>
            <Link
              href="/"
              className="px-6 py-3 rounded-full border border-[#E6E0D6] text-sm font-bold"
            >
              العودة للرئيسية
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-10 space-y-6"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
            <Store className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-xl font-extrabold">بيانات البراند والتواصل</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                اسم البراند *
              </label>
              <input suppressHydrationWarning
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="مثال: زمالك ستوديو"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                حساب إنستجرام أو تيك توك *
              </label>
              <input suppressHydrationWarning
                type="text"
                required
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder="@zamalek.studio"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                رقم الموبايل / واتساب *
              </label>
              <input suppressHydrationWarning
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01001234567"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                البريد الإلكتروني (اختياري)
              </label>
              <input suppressHydrationWarning
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hello@yourbrand.eg"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              اسم المؤسس / المسؤول (اختياري)
            </label>
            <input suppressHydrationWarning
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="مثال: علي محمود"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              نبذة عن البراند والخامات التي تقدمها *
            </label>
            <textarea suppressHydrationWarning
              rows={3}
              required
              minLength={10}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="احكِ قصة براندك، نوع القطع، وأوزان الأقمشة المصرية التي تستخدمونها..."
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              سياسة الاستبدال والاسترجاع الخاصة بالبراند *
            </label>
            <textarea suppressHydrationWarning
              rows={2}
              required
              minLength={8}
              value={returnPolicy}
              onChange={(e) => setReturnPolicy(e.target.value)}
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <button suppressHydrationWarning
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? "جاري إرسال الطلب..." : "إرسال طلب انضمام البراند"}
          </button>
        </form>
      )}
    </div>
  );
}
