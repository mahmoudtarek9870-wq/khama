"use client";

import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone, Store } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";

export default function ContactPage() {
  const { locale } = useLocale();
  const isEn = locale === "en";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-10 space-y-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
          {isEn ? "Contact Us — MERSAL" : "تواصل معنا — مرسال"}
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed">
          {isEn
            ? "Our customer and merchant support team is available daily to help track your orders, answer shipping questions, or onboard your brand onto MERSAL."
            : "فريق خدمة عملاء ومتاجر مرسال متاح يومياً لمساعدتك في متابعة طلباتك، الاستفسار عن الشحن، أو تفعيل متجرك على المنصة."}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-1.5">
            <Phone className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-sm font-extrabold">
              {isEn ? "Phone & WhatsApp" : "الهاتف / واتساب"}
            </h2>
            <p className="text-xs font-mono text-stone-700" dir="ltr">
              +20 100 123 4567
            </p>
          </div>

          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-1.5">
            <Mail className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-sm font-extrabold">
              {isEn ? "Email" : "البريد الإلكتروني"}
            </h2>
            <p className="text-xs font-mono text-stone-700" dir="ltr">
              support@mersal.eg
            </p>
          </div>

          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-1.5">
            <MessageCircle className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-sm font-extrabold">
              {isEn ? "Working Hours" : "ساعات العمل"}
            </h2>
            <p className="text-xs text-stone-700">
              {isEn ? "Daily from 10 AM to 10 PM" : "يومياً من ١٠ صباحاً حتى ١٠ مساءً"}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-[#F2EEE8] border border-[#E6E0D6] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#141414]">
            {isEn ? "Own a local fashion brand?" : "صاحب متجر ملابس محلي؟"}
          </h2>
          <p className="text-xs text-stone-600">
            {isEn
              ? "Register your brand on MERSAL and showcase your collection with transparent shipping and payouts."
              : "سجّل متجرك على مرسال واعرض منتجاتك بآلية توصيل وتحويل واضحة."}
          </p>
        </div>
        <Link
          href="/sell-with-us"
          className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-2 shrink-0"
        >
          <Store className="w-4 h-4" />
          <span>{isEn ? "Apply to Open a Store" : "تقديم طلب فتح متجر"}</span>
        </Link>
      </div>
    </div>
  );
}
