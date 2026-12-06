"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Ruler,
  Sparkles,
  X,
} from "lucide-react";
import type { ProductSize } from "@prisma/client";
import { useLocale } from "@/components/I18nProvider";
import {
  calculateSmartFit,
  getBodyBuildOptions,
  getCutTypeLabel,
  getFitPreferenceOptions,
  type BodyBuild,
  type FitFinderProductInput,
  type FitPreference,
  type FitProfile,
} from "@/lib/fit-finder";

interface SmartFitFinderModalProps {
  onClose: () => void;
  initialProfile: FitProfile | null;
  product: FitFinderProductInput;
  onApplySize: (size: ProductSize) => void;
  onSaveProfile: (profile: FitProfile | null) => void;
}

export function SmartFitFinderModal({
  onClose,
  initialProfile,
  product,
  onApplySize,
  onSaveProfile,
}: SmartFitFinderModalProps) {
  const { locale } = useLocale();
  const isEn = locale === "en";

  const [heightText, setHeightText] = useState<string>(
    String(initialProfile?.heightCm ?? 174)
  );
  const [weightText, setWeightText] = useState<string>(
    String(initialProfile?.weightKg ?? 74)
  );
  const [fitPreference, setFitPreference] = useState<FitPreference>(
    initialProfile?.fitPreference ?? "REGULAR"
  );
  const [bodyBuild, setBodyBuild] = useState<BodyBuild>(
    initialProfile?.bodyBuild ?? "AVERAGE"
  );
  const [saveToBrowser, setSaveToBrowser] = useState<boolean>(true);
  const [hasCalculated, setHasCalculated] = useState<boolean>(
    Boolean(initialProfile)
  );

  const numericHeight = Number(heightText);
  const numericWeight = Number(weightText);

  const currentProfile: FitProfile = useMemo(
    () => ({
      heightCm: Math.min(
        210,
        Math.max(
          145,
          Number.isFinite(numericHeight) && numericHeight > 0
            ? numericHeight
            : 174
        )
      ),
      weightKg: Math.min(
        140,
        Math.max(
          40,
          Number.isFinite(numericWeight) && numericWeight > 0
            ? numericWeight
            : 74
        )
      ),
      fitPreference,
      bodyBuild,
    }),
    [numericHeight, numericWeight, fitPreference, bodyBuild]
  );

  const result = useMemo(
    () =>
      hasCalculated
        ? calculateSmartFit(currentProfile, product, "", locale)
        : null,
    [hasCalculated, currentProfile, product, locale]
  );

  const fitOptions = useMemo(() => getFitPreferenceOptions(locale), [locale]);
  const buildOptions = useMemo(() => getBodyBuildOptions(locale), [locale]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setHasCalculated(true);
    if (saveToBrowser) {
      onSaveProfile(currentProfile);
    } else {
      onSaveProfile(null);
    }
  };

  const handleApplyAndClose = () => {
    if (!result) return;
    if (saveToBrowser) {
      onSaveProfile(currentProfile);
    }
    if (result.isAvailableInSelectedColor) {
      onApplySize(result.recommendedSize);
      onClose();
      return;
    }
    const alt = result.alternativeSuggestion;
    if (alt?.size) {
      onApplySize(alt.size);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Smart Fit Finder" : "حاسبة المقاس الذكية"}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-7 space-y-5 shadow-2xl border border-[#E6E0D6]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-100">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? "Smart Fit Finder · MERSAL FIT"
                  : "حاسبة المقاس الذكية · MERSAL FIT"}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#141414]">
              {isEn ? "Find Your Exact Fit" : "اعرف مقاسك بالظبط"}
            </h3>
            <p className="text-xs text-stone-500">
              {isEn
                ? "We recommend the best size based on your measurements, garment cut, and verified buyer fit reviews."
                : "نحسب المقاس الأنسب لك بناءً على قياساتك، قصّة القطعة، وتقييمات المشترين الفعلية."}
            </p>
          </div>
          <button
            suppressHydrationWarning
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "إغلاق"}
            className="p-2 rounded-full hover:bg-stone-100 text-stone-500 hover:text-[#141414] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCalculate} className="space-y-5">
          {/* Height & Weight Sliders + Numeric Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#141414]">
                  {isEn ? "Height (cm)" : "الطول (سم)"}
                </label>
                <div className="flex items-center gap-1">
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={145}
                    max={210}
                    value={heightText}
                    onChange={(e) => setHeightText(e.target.value)}
                    onBlur={() => setHeightText(String(currentProfile.heightCm))}
                    className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-center text-sm font-extrabold focus:outline-none focus:border-[#141414]"
                  />
                  <span className="text-xs text-stone-500 font-bold">
                    {isEn ? "cm" : "سم"}
                  </span>
                </div>
              </div>
              <input
                suppressHydrationWarning
                type="range"
                min={145}
                max={210}
                value={currentProfile.heightCm}
                onChange={(e) => setHeightText(e.target.value)}
                className="w-full accent-[#141414] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-stone-400 font-semibold">
                <span>{isEn ? "145 cm" : "145 سم"}</span>
                <span>{isEn ? "210 cm" : "210 سم"}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#141414]">
                  {isEn ? "Weight (kg)" : "الوزن (كجم)"}
                </label>
                <div className="flex items-center gap-1">
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={40}
                    max={140}
                    value={weightText}
                    onChange={(e) => setWeightText(e.target.value)}
                    onBlur={() => setWeightText(String(currentProfile.weightKg))}
                    className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-center text-sm font-extrabold focus:outline-none focus:border-[#141414]"
                  />
                  <span className="text-xs text-stone-500 font-bold">
                    {isEn ? "kg" : "كجم"}
                  </span>
                </div>
              </div>
              <input
                suppressHydrationWarning
                type="range"
                min={40}
                max={140}
                value={currentProfile.weightKg}
                onChange={(e) => setWeightText(e.target.value)}
                className="w-full accent-[#141414] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-stone-400 font-semibold">
                <span>{isEn ? "40 kg" : "40 كجم"}</span>
                <span>{isEn ? "140 kg" : "140 كجم"}</span>
              </div>
            </div>
          </div>

          {/* Fit Preference 3 Visual Cards */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold text-stone-600 block">
              {isEn ? "Preferred Fit" : "تفضيل اللبس المفضل لك"}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {fitOptions.map((opt) => {
                const active = fitPreference === opt.key;
                return (
                  <button
                    suppressHydrationWarning
                    key={opt.key}
                    type="button"
                    onClick={() => setFitPreference(opt.key)}
                    className={`text-start p-3.5 rounded-2xl border transition cursor-pointer space-y-1 ${
                      active
                        ? "bg-[#141414] text-white border-[#141414] shadow-sm"
                        : "bg-[#FAF8F5] text-[#141414] border-[#E6E0D6] hover:border-stone-400"
                    }`}
                  >
                    <span className="block text-xs font-extrabold">
                      {opt.label}
                    </span>
                    <span
                      className={`block text-[11px] leading-snug ${
                        active ? "text-stone-300" : "text-stone-500"
                      }`}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Body Build Pills */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold text-stone-600 block">
              {isEn ? "Body Build" : "بنية الجسم"}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {buildOptions.map((b) => {
                const active = bodyBuild === b.key;
                return (
                  <button
                    suppressHydrationWarning
                    key={b.key}
                    type="button"
                    onClick={() => setBodyBuild(b.key)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                      active
                        ? "bg-[#141414] text-white border-[#141414]"
                        : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-stone-400"
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Persist Opt-in */}
          <label className="flex items-center gap-2.5 text-xs font-semibold text-stone-700 cursor-pointer select-none">
            <input
              suppressHydrationWarning
              type="checkbox"
              checked={saveToBrowser}
              onChange={(e) => setSaveToBrowser(e.target.checked)}
              className="w-4 h-4 accent-[#141414] rounded cursor-pointer"
            />
            <span>
              {isEn
                ? "Save my measurements for automatic fit recommendations across MERSAL"
                : "حفظ قياساتي للاقتراح التلقائي على كل المنتجات في مرسال"}
            </span>
          </label>

          <button
            suppressHydrationWarning
            type="submit"
            className="w-full py-3.5 rounded-full bg-[#A45A45] text-white font-extrabold text-sm hover:bg-[#8d4a37] transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Ruler className="w-4 h-4" />
            <span>{isEn ? "Calculate My Size" : "احسب مقاسي"}</span>
          </button>
        </form>

        {/* Result Card */}
        {result && (
          <div className="rounded-3xl bg-[#FAF8F5] border-2 border-[#141414] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl bg-[#141414] text-white flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] text-stone-300 font-bold">
                    {isEn ? "SIZE" : "المقاس"}
                  </span>
                  <span className="text-2xl font-extrabold leading-none mt-0.5">
                    {result.recommendedSize}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[#141414]">
                      {isEn
                        ? `Recommended Size: ${result.recommendedSize}`
                        : `نوصي بمقاس ${result.recommendedSize}`}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#E6E0D6] text-[10px] font-bold text-stone-600">
                      {isEn
                        ? getCutTypeLabel(result.garmentCut, locale)
                        : `قصّة القطعة: ${getCutTypeLabel(
                            result.garmentCut,
                            locale
                          )}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-emerald-800">
                      {isEn
                        ? `${result.confidence}% Match`
                        : `نسبة التطابق ${result.confidence}%`}
                    </span>
                    <div className="w-24 h-2 rounded-full bg-stone-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-700 transition-all duration-500"
                        style={{ width: `${result.confidence}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {result.isAvailableInSelectedColor ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `In Stock (${result.selectedColorStock})`
                      : `متوفر بالمقاس (${result.selectedColorStock})`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{isEn ? "Out of Stock" : "نفد حالياً"}</span>
                </span>
              )}
            </div>

            {/* Dynamic Locale Explanation Bullets */}
            <ul className="space-y-1.5 text-xs text-stone-700 pt-2 border-t border-[#E6E0D6]">
              {result.reasons.map((reason, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-[#A45A45] font-extrabold mt-0.5">•</span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>

            {/* Alternative Stock Alert if Out of Stock */}
            {!result.isAvailableInSelectedColor &&
              result.alternativeSuggestion && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-2">
                  <p className="font-bold">
                    {result.alternativeSuggestion.message}
                  </p>
                </div>
              )}

            {/* Apply Action Button */}
            {(result.isAvailableInSelectedColor ||
              (result.alternativeSuggestion &&
                result.alternativeSuggestion.kind !== "NONE")) && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={handleApplyAndClose}
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-emerald-800 transition cursor-pointer"
              >
                {result.isAvailableInSelectedColor
                  ? isEn
                    ? `Select Size ${result.recommendedSize} & Close`
                    : `اختيار مقاس ${result.recommendedSize} وإغلاق`
                  : isEn
                  ? `Select Closest Size ${result.alternativeSuggestion?.size} & Close`
                  : `اختيار المقاس البديل ${result.alternativeSuggestion?.size} وإغلاق`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
