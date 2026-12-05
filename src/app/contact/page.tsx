"use client";

import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone, Store } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";
import { SocialLinksBar } from "@/components/SocialLinksBar";
import { SITE_CONTACT } from "@/lib/site-config";

export default function ContactPage() {
  const { locale } = useLocale();
  const isEn = locale === "en";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-10 space-y-5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
          {isEn ? "Contact Us — MERSAL" : "تواصل معنا — مرسال"}
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed">
          {isEn
            ? "Our customer and merchant support team is available daily to help track your orders, answer shipping questions, or onboard your brand onto MERSAL."
            : "فريق خدمة عملاء ومتاجر مرسال متاح يومياً لمساعدتك في متابعة طلباتك، الاستفسار عن الشحن، أو تفعيل متجرك على المنصة."}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <a
            href={SITE_CONTACT.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] hover:border-emerald-500 p-4 space-y-1.5 transition block"
          >
            <Phone className="w-5 h-5 text-emerald-600" />
            <h2 className="text-sm font-extrabold text-[#141414]">
              {isEn ? "WhatsApp & Phone" : "واتساب والهاتف"}
            </h2>
            <p className="text-xs font-mono font-bold text-stone-700" dir="ltr">
              {SITE_CONTACT.whatsappDisplay}
            </p>
            <p className="text-[11px] font-bold text-emerald-700">
              {isEn ? "Chat on WhatsApp →" : "اضغط للمحادثة على واتساب"}
            </p>
          </a>

          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-1.5">
            <Mail className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-sm font-extrabold">
              {isEn ? "Email" : "البريد الإلكتروني"}
            </h2>
            <p className="text-xs font-mono text-stone-700" dir="ltr">
              {SITE_CONTACT.supportEmail}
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

        <div className="pt-3 border-t border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-extrabold text-stone-700">
            {isEn ? "Official Social Channels" : "حسابات مرسال الرسمية"}
          </p>
          <SocialLinksBar variant="light" showLabels />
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
