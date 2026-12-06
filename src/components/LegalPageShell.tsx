"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";
import { SITE_CONTACT } from "@/lib/site-config";

export interface LegalSection {
  titleAr: string;
  titleEn: string;
  paragraphsAr: string[];
  paragraphsEn: string[];
  bulletsAr?: string[];
  bulletsEn?: string[];
}

export function LegalPageShell({
  badgeAr,
  badgeEn,
  titleAr,
  titleEn,
  updatedAr,
  updatedEn,
  introAr,
  introEn,
  sections,
  activePath,
}: {
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  updatedAr: string;
  updatedEn: string;
  introAr: string;
  introEn: string;
  sections: LegalSection[];
  activePath: "/privacy" | "/terms" | "/returns-policy";
}) {
  const { locale } = useLocale();
  const isEn = locale === "en";
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  const legalLinks = [
    {
      href: "/privacy" as const,
      labelAr: "سياسة الخصوصية",
      labelEn: "Privacy Policy",
    },
    {
      href: "/terms" as const,
      labelAr: "الشروط والأحكام",
      labelEn: "Terms of Service",
    },
    {
      href: "/returns-policy" as const,
      labelAr: "الاستبدال والاسترجاع",
      labelEn: "Returns & Refunds",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-600 hover:text-[#141414] transition"
        >
          <BackIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? "Back to MERSAL Home" : "العودة إلى الرئيسية"}</span>
        </Link>

        <nav
          aria-label={isEn ? "Legal documents" : "الصفحات القانونية"}
          className="flex flex-wrap items-center gap-1.5"
        >
          {legalLinks.map((item) => {
            const isActive = item.href === activePath;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  isActive
                    ? "bg-[#141414] text-white border-[#141414]"
                    : "bg-white text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                }`}
              >
                {isEn ? item.labelEn : item.labelAr}
              </Link>
            );
          })}
        </nav>
      </div>

      <article className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-10 space-y-8 shadow-sm">
        <header className="space-y-3 border-b border-[#E6E0D6] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-extrabold">
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? badgeEn : badgeAr}</span>
            </span>
            <span className="text-[11px] font-semibold text-stone-500">
              {isEn ? updatedEn : updatedAr}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414] leading-snug">
            {isEn ? titleEn : titleAr}
          </h1>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            {isEn ? introEn : introAr}
          </p>
        </header>

        <div className="space-y-7">
          {sections.map((section, idx) => {
            const title = isEn ? section.titleEn : section.titleAr;
            const paragraphs = isEn ? section.paragraphsEn : section.paragraphsAr;
            const bullets = isEn ? section.bulletsEn : section.bulletsAr;

            return (
              <section key={idx} className="space-y-2.5">
                <h2 className="text-base sm:text-lg font-extrabold text-[#141414]">
                  {idx + 1}. {title}
                </h2>
                {paragraphs.map((p, pIdx) => (
                  <p
                    key={pIdx}
                    className="text-xs sm:text-sm text-stone-700 leading-relaxed"
                  >
                    {p}
                  </p>
                ))}
                {bullets && bullets.length > 0 && (
                  <ul className="list-disc ps-5 space-y-1.5 text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        <footer className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-[#141414] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#A45A45]" aria-hidden="true" />
              <span>
                {isEn
                  ? "Questions or Compliance Requests?"
                  : "لديك استفسار أو طلب بخصوص بياناتك؟"}
              </span>
            </p>
            <p className="text-xs text-stone-600">
              {isEn
                ? `${SITE_CONTACT.locationEn} · ${SITE_CONTACT.supportHoursEn}`
                : `${SITE_CONTACT.locationAr} · ${SITE_CONTACT.supportHoursAr}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`mailto:${SITE_CONTACT.supportEmail}`}
              className="px-4 py-2 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-bold text-[#141414] inline-flex items-center gap-1.5 transition"
            >
              <Mail className="w-3.5 h-3.5 text-[#A45A45]" aria-hidden="true" />
              <span dir="ltr">{SITE_CONTACT.supportEmail}</span>
            </a>
            {SITE_CONTACT.hasWhatsApp && (
              <a
                href={SITE_CONTACT.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-full bg-[#141414] text-white hover:bg-[#A45A45] text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? "WhatsApp Support" : "دعم واتساب"}</span>
              </a>
            )}
          </div>
        </footer>
      </article>
    </div>
  );
}
