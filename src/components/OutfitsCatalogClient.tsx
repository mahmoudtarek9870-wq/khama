"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Layers, Sparkles } from "lucide-react";
import type { OutfitDTO } from "@/lib/outfits";
import {
  GENDER_PREFERENCES,
  getGenderPreferenceLabel,
  prioritizeByGender,
  type GenderPreference,
} from "@/lib/gender";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { OutfitCard } from "@/components/OutfitCard";

export function OutfitsCatalogClient({
  outfits,
  initialGender = "ALL",
  hasExplicitUrlGender = false,
}: {
  outfits: OutfitDTO[];
  initialGender?: GenderPreference;
  hasExplicitUrlGender?: boolean;
}) {
  const { authLoading, genderPreference, setGenderPreference } = useAuthCart();
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const [selectedGender, setSelectedGender] =
    useState<GenderPreference>(initialGender);
  const [selectedVendorSlug, setSelectedVendorSlug] = useState<string>("ALL");
  const [availableOnly, setAvailableOnly] = useState<boolean>(true);
  const userToggledGenderRef = useRef(false);

  useEffect(() => {
    if (authLoading || hasExplicitUrlGender || userToggledGenderRef.current) {
      return;
    }
    if (genderPreference !== selectedGender) {
      Promise.resolve().then(() => {
        setSelectedGender(genderPreference);
      });
    }
  }, [authLoading, hasExplicitUrlGender, genderPreference, selectedGender]);

  const handleSelectGender = (next: GenderPreference) => {
    userToggledGenderRef.current = true;
    setSelectedGender(next);
    setSelectedVendorSlug("ALL");
    void setGenderPreference(next);
    if (typeof window !== "undefined") {
      const target =
        next === "ALL" ? "/outfits" : `/outfits?gender=${encodeURIComponent(next)}`;
      window.history.replaceState(null, "", target);
    }
  };

  const genderMatchedOutfits = useMemo(() => {
    if (selectedGender === "ALL") return outfits;
    const matched = outfits.filter(
      (o) => o.gender === selectedGender || o.gender === "UNISEX"
    );
    return prioritizeByGender(matched, selectedGender);
  }, [outfits, selectedGender]);

  const vendorChips = useMemo(() => {
    const map = new Map<string, { slug: string; name: string }>();
    for (const o of genderMatchedOutfits) {
      if (!map.has(o.vendor.slug)) {
        map.set(o.vendor.slug, {
          slug: o.vendor.slug,
          name: localize(o.vendor.storeName, o.vendor.storeNameEn),
        });
      }
    }
    return Array.from(map.values());
  }, [genderMatchedOutfits, localize]);

  const filteredOutfits = useMemo(() => {
    return genderMatchedOutfits
      .filter((o) => {
        if (availableOnly && !o.isAvailable) return false;
        if (selectedVendorSlug !== "ALL" && o.vendor.slug !== selectedVendorSlug) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
  }, [genderMatchedOutfits, availableOnly, selectedVendorSlug]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Breadcrumb + Header */}
      <div className="space-y-4">
        <nav className="flex items-center gap-2 text-xs text-stone-500">
          <Link href="/" className="hover:text-[#141414]">
            {isEn ? "Home" : "الرئيسية"}
          </Link>
          <span>/</span>
          <span className="font-bold text-[#141414]">{t("navOutfits")}</span>
        </nav>

        <div className="rounded-3xl bg-white border border-[#E6E0D6] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t("outfitBadgeLabel")}</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
              {t("shopTheLookHeading")}
            </h1>
            <p className="text-sm text-stone-600">{t("shopTheLookSub")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-extrabold">
              {isEn
                ? `${filteredOutfits.length} Curated Looks`
                : `${filteredOutfits.length} طقم منسّق`}
            </div>
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#E6E0D6] text-xs font-extrabold hover:border-[#141414] transition"
            >
              <span>{isEn ? "Browse Individual Pieces" : "تصفح القطع المنفردة"}</span>
              <ForwardArrow className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Gender Personalization Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={isEn ? "Gender preference" : "تصفية الأطقم حسب الفئة"}
          className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] p-1"
        >
          {GENDER_PREFERENCES.map((pref) => {
            const active = selectedGender === pref;
            return (
              <button
                key={pref}
                suppressHydrationWarning
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectGender(pref)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#141414] text-white shadow-sm"
                    : "text-stone-600 hover:text-[#141414]"
                }`}
              >
                {getGenderPreferenceLabel(pref, locale)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E6E0D6] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setSelectedVendorSlug("ALL")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              selectedVendorSlug === "ALL"
                ? "bg-[#141414] text-white"
                : "bg-[#FAF8F5] text-stone-700 hover:bg-stone-200"
            }`}
          >
            {isEn
              ? `All Brands (${genderMatchedOutfits.length})`
              : `كل المتاجر (${genderMatchedOutfits.length})`}
          </button>

          {vendorChips.map((vendor) => (
            <button
              suppressHydrationWarning
              key={vendor.slug}
              type="button"
              onClick={() => setSelectedVendorSlug(vendor.slug)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                selectedVendorSlug === vendor.slug
                  ? "bg-[#141414] text-white"
                  : "bg-[#FAF8F5] text-stone-700 hover:bg-stone-200"
              }`}
            >
              {vendor.name}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer select-none">
          <input
            suppressHydrationWarning
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
            className="w-4 h-4 accent-[#141414]"
          />
          <span>
            {isEn ? "Ready to order only" : "الأطقم المتاحة بالكامل فقط"}
          </span>
        </label>
      </div>

      {/* Outfits Grid */}
      {filteredOutfits.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
          <Layers className="w-10 h-10 text-stone-300 mx-auto" />
          <h2 className="text-lg font-extrabold text-[#141414]">
            {isEn
              ? "No outfits match your current filter"
              : "لا توجد أطقم تطابق التحديد الحالي"}
          </h2>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            {isEn
              ? "Try viewing all participating brands or unchecking the availability filter."
              : "جرّب عرض كل المتاجر أو إلغاء تصفية الأطقم المتاحة فقط."}
          </p>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => {
              setSelectedVendorSlug("ALL");
              setAvailableOnly(false);
              handleSelectGender("ALL");
            }}
            className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold cursor-pointer"
          >
            {isEn ? "Show All Outfits" : "عرض كل الأطقم"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredOutfits.map((outfit, idx) => (
            <OutfitCard key={outfit.id} outfit={outfit} priority={idx < 3} />
          ))}
        </div>
      )}
    </div>
  );
}
