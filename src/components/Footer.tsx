"use client";

import Link from "next/link";
import { Mail, MapPin, MessageCircle, Clock } from "lucide-react";
import { useLocale } from "@/components/I18nProvider";
import { MersalLogoMark } from "@/components/MersalLogoMark";
import { SocialLinksBar } from "@/components/SocialLinksBar";
import { SITE_CONTACT } from "@/lib/site-config";

export function Footer() {
  const { t, locale } = useLocale();
  const isEn = locale === "en";

  return (
    <footer className="bg-[#141414] text-[#FAF8F5] mt-14 border-t border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 group"
            >
              <MersalLogoMark
                tone="onDark"
                className="w-7 h-7 sm:w-8 sm:h-8 shrink-0"
              />
              <span className="text-2xl font-extrabold leading-none">
                {t("brandName")}
              </span>
            </Link>
            <span className="text-xs tracking-[0.25em] text-stone-400 font-semibold">
              {isEn ? "EGYPTIAN MARKETPLACE" : "MERSAL MARKETPLACE"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-stone-400 leading-relaxed max-w-md">
            {t("footerTagline")}
          </p>
          <div className="pt-1 space-y-2">
            <p className="text-[11px] font-bold text-stone-400">
              {isEn ? "Connect & Follow MERSAL" : "تواصل وتابع مرسال"}
            </p>
            <SocialLinksBar variant="dark" />
          </div>
        </div>

        <div className="md:col-span-2 space-y-2.5">
          <h3 className="text-sm font-bold text-white">
            {t("footerExploreHeading")}
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-sm text-stone-400">
            <li>
              <Link href="/?category=men" className="hover:text-white transition">
                {t("footerMen")}
              </Link>
            </li>
            <li>
              <Link
                href="/?category=women"
                className="hover:text-white transition"
              >
                {t("footerWomen")}
              </Link>
            </li>
            <li>
              <Link href="/outfits" className="hover:text-white transition">
                {t("navOutfits")}
              </Link>
            </li>
            <li>
              <Link href="/shop" className="hover:text-white transition">
                {t("footerAllCategories")}
              </Link>
            </li>
            <li>
              <Link href="/brands" className="hover:text-white transition">
                {t("footerStores")}
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-2.5">
          <h3 className="text-sm font-bold text-white">
            {t("footerUsersHeading")}
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-sm text-stone-400">
            <li>
              <Link href="/orders" className="hover:text-white transition">
                {t("footerOrders")}
              </Link>
            </li>
            <li>
              <Link href="/sell-with-us" className="hover:text-white transition">
                {t("footerSellWithUs")}
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-white transition">
                {t("footerCart")}
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-white transition">
                {isEn ? "Privacy Policy" : "سياسة الخصوصية"}
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-white transition">
                {isEn ? "Terms of Service" : "الشروط والأحكام"}
              </Link>
            </li>
            <li>
              <Link href="/returns-policy" className="hover:text-white transition">
                {isEn ? "Returns & Refunds Policy" : "سياسة الاستبدال والاسترجاع"}
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-2.5">
          <h3 className="text-sm font-bold text-white">
            {isEn ? "Support & Business Info" : "الدعم وبيانات التواصل"}
          </h3>
          <ul className="space-y-2 text-xs text-stone-400">
            <li>
              <a
                href={`mailto:${SITE_CONTACT.supportEmail}`}
                className="inline-flex items-center gap-2 hover:text-white transition"
              >
                <Mail className="w-3.5 h-3.5 text-[#D99B52] shrink-0" aria-hidden="true" />
                <span dir="ltr">{SITE_CONTACT.supportEmail}</span>
              </a>
            </li>
            {SITE_CONTACT.hasWhatsApp && (
              <li>
                <a
                  href={SITE_CONTACT.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-white transition"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span dir="ltr">{SITE_CONTACT.whatsappDisplay}</span>
                </a>
              </li>
            )}
            <li className="inline-flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
              <span>
                {isEn
                  ? SITE_CONTACT.supportHoursEn
                  : SITE_CONTACT.supportHoursAr}
              </span>
            </li>
            <li className="inline-flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
              <span>
                {isEn ? SITE_CONTACT.locationEn : SITE_CONTACT.locationAr}
              </span>
            </li>
            <li className="pt-1">
              <Link
                href="/contact"
                className="text-xs font-bold text-[#D99B52] hover:underline"
              >
                {t("footerContact")}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
          <span>{t("footerCopyright")}</span>
          <span>{t("footerPaymentSummary")}</span>
        </div>
      </div>
    </footer>
  );
}
