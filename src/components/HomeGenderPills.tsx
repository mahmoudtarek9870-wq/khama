"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import {
  GENDER_PREFERENCES,
  getGenderPreferenceLabel,
  type GenderPreference,
} from "@/lib/gender";

interface HomeGenderPillsProps {
  activeGender: GenderPreference;
}

export function HomeGenderPills({ activeGender }: HomeGenderPillsProps) {
  const router = useRouter();
  const { setGenderPreference } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const [switchingTo, setSwitchingTo] = useState<GenderPreference | null>(null);

  const handleSelect = async (pref: GenderPreference) => {
    if (switchingTo) return;
    setSwitchingTo(pref);
    try {
      await setGenderPreference(pref);
      const target = pref === "ALL" ? "/" : `/?gender=${pref}`;
      if (typeof window !== "undefined") {
        const current = `${window.location.pathname}${window.location.search}`;
        if (current === target) {
          router.refresh();
          return;
        }
      }
      router.push(target);
    } finally {
      setSwitchingTo(null);
    }
  };

  const currentSelection = switchingTo ?? activeGender;

  return (
    <div
      role="group"
      aria-label={isEn ? "Filter by gender" : "تصفية حسب الفئة"}
      className="flex flex-wrap items-center gap-2"
    >
      {GENDER_PREFERENCES.map((pref) => {
        const active = currentSelection === pref;
        return (
          <button
            key={pref}
            suppressHydrationWarning
            type="button"
            aria-pressed={active}
            disabled={Boolean(switchingTo)}
            onClick={() => void handleSelect(pref)}
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold transition cursor-pointer disabled:opacity-70 ${
              active
                ? "bg-[#141414] text-white"
                : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
            }`}
          >
            {getGenderPreferenceLabel(pref, locale)}
          </button>
        );
      })}
    </div>
  );
}
