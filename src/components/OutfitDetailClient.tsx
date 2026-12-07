"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Layers,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import type { ProductSize } from "@prisma/client";
import type { OutfitDTO, OutfitItemDTO, OutfitPieceVariantDTO } from "@/lib/outfits";
import { PRODUCT_SIZES, formatEGP, roundMoney } from "@/lib/constants";
import { encodeRouteSlug } from "@/lib/slugs";
import {
  calculateSmartFit,
  type FitFinderResult,
  type FitProfile,
} from "@/lib/fit-finder";
const SmartFitFinderModal = dynamic(
  () =>
    import("@/components/SmartFitFinderModal").then(
      (mod) => mod.SmartFitFinderModal
    ),
  { ssr: false }
);
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { VisitorAffinityTracker } from "@/lib/ranking/VisitorAffinityTracker";
import {
  inferPriceTierFromPrice,
  inferStyleTagsFromText,
} from "@/lib/ranking/ranking_config";

const FIT_PROFILE_STORAGE_KEY = "khama_fit_profile";

function getDistinctVariantsInfo(variants: OutfitPieceVariantDTO[]) {
  const colorNames = Array.from(new Set(variants.map((v) => v.colorName)));
  const sizeSet = new Set(variants.map((v) => v.size));
  const distinctSizes = PRODUCT_SIZES.filter((s) => sizeSet.has(s));
  return {
    colorNames,
    distinctSizes,
    isSingleVariant:
      variants.length <= 1 ||
      (colorNames.length <= 1 && distinctSizes.length <= 1),
  };
}

function pickInitialVariant(
  item: OutfitItemDTO
): OutfitPieceVariantDTO | null {
  const { variants } = item.product;
  if (variants.length === 0) return null;
  const firstInStock = variants.find((v) => v.stockQuantity > 0);
  return firstInStock ?? variants[0] ?? null;
}

function buildInitialSelections(outfit: OutfitDTO): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const item of outfit.items) {
    const picked = pickInitialVariant(item);
    if (picked) {
      initial[item.product.id] = picked.id;
    }
  }
  return initial;
}

export function OutfitDetailClient({
  initialOutfit,
}: {
  initialOutfit: OutfitDTO;
}) {
  const { addOutfitBundleToCart, cartCount, showToast } = useAuthCart();
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const outfit = initialOutfit;
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    buildInitialSelections(initialOutfit)
  );
  const manualOverrideIdsRef = useRef<Set<string>>(new Set());

  const [savedFitProfile, setSavedFitProfile] = useState<FitProfile | null>(
    null
  );
  const [fitModalProductId, setFitModalProductId] = useState<string | null>(
    null
  );
  const [addedSetsThisVisit, setAddedSetsThisVisit] = useState(0);

  const applyRecommendedProfileToPieces = (
    profile: FitProfile,
    activeLocale: "ar" | "en",
    respectManualOverrides: boolean
  ) => {
    setSelections((prev) => {
      const next = { ...prev };
      let changed = false;

      for (const item of outfit.items) {
        const { isSingleVariant } = getDistinctVariantsInfo(
          item.product.variants
        );
        if (isSingleVariant) continue;
        if (
          respectManualOverrides &&
          manualOverrideIdsRef.current.has(item.product.id)
        ) {
          continue;
        }

        const currentVar =
          item.product.variants.find((v) => v.id === next[item.product.id]) ??
          item.product.variants[0];
        const colorHex =
          currentVar?.colorHex ?? item.product.colors[0]?.colorHex ?? "";

        const fit = calculateSmartFit(
          profile,
          {
            title: item.product.title,
            description: item.product.description,
            categorySlug: item.product.category.slug,
            sizeChartJson: item.product.sizeChartJson,
            variants: item.product.variants,
            reviews: item.product.reviews,
          },
          colorHex,
          activeLocale
        );

        const matchInColor = item.product.variants.find(
          (v) =>
            v.colorHex === colorHex &&
            v.size === fit.recommendedSize &&
            v.stockQuantity > 0
        );
        const matchAnyColor = item.product.variants.find(
          (v) => v.size === fit.recommendedSize && v.stockQuantity > 0
        );
        const bestVariant = matchInColor ?? matchAnyColor;
        if (bestVariant && next[item.product.id] !== bestVariant.id) {
          next[item.product.id] = bestVariant.id;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  };

  // Hydration-safe read of saved Smart Fit Profile after mount
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem(FIT_PROFILE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<FitProfile>;
        if (
          typeof parsed.heightCm === "number" &&
          typeof parsed.weightKg === "number" &&
          (parsed.fitPreference === "FITTED" ||
            parsed.fitPreference === "REGULAR" ||
            parsed.fitPreference === "OVERSIZED")
        ) {
          const validProfile: FitProfile = {
            heightCm: parsed.heightCm,
            weightKg: parsed.weightKg,
            fitPreference: parsed.fitPreference,
            bodyBuild:
              parsed.bodyBuild === "SLIM" ||
              parsed.bodyBuild === "AVERAGE" ||
              parsed.bodyBuild === "BROAD"
                ? parsed.bodyBuild
                : "AVERAGE",
          };
          setSavedFitProfile(validProfile);
          applyRecommendedProfileToPieces(validProfile, locale, true);
        }
      } catch {
        // ignore malformed storage
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveFitProfile = (profile: FitProfile | null) => {
    setSavedFitProfile(profile);
    try {
      if (profile) {
        localStorage.setItem(FIT_PROFILE_STORAGE_KEY, JSON.stringify(profile));
        applyRecommendedProfileToPieces(profile, locale, false);
      } else {
        localStorage.removeItem(FIT_PROFILE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  // Dynamically re-evaluate Smart Fit predictions for all multi-size pieces
  // whenever savedFitProfile, variant selections, or active locale changes.
  const fitByProductId = useMemo(() => {
    const map = new Map<string, FitFinderResult>();
    if (!savedFitProfile) return map;

    for (const item of outfit.items) {
      const { isSingleVariant } = getDistinctVariantsInfo(
        item.product.variants
      );
      if (isSingleVariant) continue;

      const selectedId = selections[item.product.id];
      const currentVar =
        item.product.variants.find((v) => v.id === selectedId) ??
        item.product.variants[0];
      const colorHex =
        currentVar?.colorHex ?? item.product.colors[0]?.colorHex ?? "";

      map.set(
        item.product.id,
        calculateSmartFit(
          savedFitProfile,
          {
            title: item.product.title,
            description: item.product.description,
            categorySlug: item.product.category.slug,
            sizeChartJson: item.product.sizeChartJson,
            variants: item.product.variants,
            reviews: item.product.reviews,
          },
          colorHex,
          locale
        )
      );
    }

    return map;
  }, [savedFitProfile, outfit.items, selections, locale]);

  const syncedFitSizeRef = useRef<ProductSize | null>(null);
  useEffect(() => {
    const firstFit = Array.from(fitByProductId.values())[0];
    if (
      firstFit?.recommendedSize &&
      syncedFitSizeRef.current !== firstFit.recommendedSize
    ) {
      syncedFitSizeRef.current = firstFit.recommendedSize;
      VisitorAffinityTracker.recordPreferredSize(firstFit.recommendedSize);
    }
  }, [fitByProductId]);

  const handleSelectColor = (item: OutfitItemDTO, colorName: string) => {
    manualOverrideIdsRef.current.add(item.product.id);
    const currentId = selections[item.product.id];
    const currentVar = item.product.variants.find((v) => v.id === currentId);
    const matchingVariants = item.product.variants.filter(
      (v) => v.colorName === colorName
    );
    if (matchingVariants.length === 0) return;

    const sameSizeInStock =
      currentVar &&
      matchingVariants.find(
        (v) => v.size === currentVar.size && v.stockQuantity > 0
      );
    const anyInStock = matchingVariants.find((v) => v.stockQuantity > 0);
    const sameSizeFallback =
      currentVar && matchingVariants.find((v) => v.size === currentVar.size);
    const chosen =
      sameSizeInStock ?? anyInStock ?? sameSizeFallback ?? matchingVariants[0]!;

    setSelections((prev) => ({
      ...prev,
      [item.product.id]: chosen.id,
    }));
  };

  const handleSelectVariant = (productId: string, variantId: string) => {
    manualOverrideIdsRef.current.add(productId);
    setSelections((prev) => ({
      ...prev,
      [productId]: variantId,
    }));
  };

  const selectedPieceSummaries = useMemo(() => {
    return outfit.items.map((item) => {
      const chosen =
        item.product.variants.find((v) => v.id === selections[item.product.id]) ??
        pickInitialVariant(item);
      const unitPrice = roundMoney(
        chosen?.priceOverride ?? item.product.basePrice
      );
      return {
        item,
        chosenVariant: chosen,
        unitPrice,
        inStock: Boolean(chosen && chosen.stockQuantity > 0 && item.product.isActive),
      };
    });
  }, [outfit.items, selections]);

  const liveIndividualTotal = roundMoney(
    selectedPieceSummaries.reduce((sum, p) => sum + p.unitPrice, 0)
  );
  const liveEffectiveBundlePrice =
    liveIndividualTotal > 0 && outfit.bundlePrice < liveIndividualTotal
      ? roundMoney(outfit.bundlePrice)
      : liveIndividualTotal;
  const liveSavings = roundMoney(
    Math.max(0, liveIndividualTotal - liveEffectiveBundlePrice)
  );
  const liveSavingsPct =
    liveIndividualTotal > 0
      ? Math.round((liveSavings / liveIndividualTotal) * 100)
      : 0;

  const canAddCompleteOutfit =
    outfit.isActive &&
    outfit.items.length >= 2 &&
    selectedPieceSummaries.length === outfit.items.length &&
    selectedPieceSummaries.every((s) => s.inStock && s.chosenVariant !== null);

  const firstMultiSizeItem = useMemo(() => {
    return (
      outfit.items.find(
        (item) => !getDistinctVariantsInfo(item.product.variants).isSingleVariant
      ) ?? outfit.items[0] ?? null
    );
  }, [outfit.items]);

  const modalItem = useMemo(() => {
    if (!fitModalProductId) return null;
    return (
      outfit.items.find((i) => i.product.id === fitModalProductId) ?? null
    );
  }, [fitModalProductId, outfit.items]);

  const handleAddCompleteOutfit = () => {
    if (!canAddCompleteOutfit) {
      showToast(
        isEn
          ? "Please make sure every piece has an in-stock size selected"
          : "يرجى التأكد من توفر مقاس متاح في المخزون لكل قطعة بالطقم",
        "error"
      );
      return;
    }
    const variantIds = selectedPieceSummaries.map((s) => s.chosenVariant!.id);
    addOutfitBundleToCart(outfit.id, variantIds);
    setAddedSetsThisVisit((c) => c + 1);

    for (const s of selectedPieceSummaries) {
      const tags = inferStyleTagsFromText(
        `${s.item.product.title} ${s.item.product.description}`,
        s.item.product.category.slug
      );
      VisitorAffinityTracker.recordAddToCart(
        tags,
        inferPriceTierFromPrice(s.unitPrice),
        s.chosenVariant!.size,
        s.item.product.gender
      );
    }
  };

  const displayTitle = localize(outfit.title, outfit.titleEn);
  const displayDesc = localize(outfit.description ?? "", outfit.descriptionEn);
  const displayVendor = localize(
    outfit.vendor.storeName,
    outfit.vendor.storeNameEn
  );
  const displayPolicy = localize(
    outfit.vendor.returnPolicy,
    outfit.vendor.returnPolicyEn
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
        <Link href="/" className="hover:text-[#141414]">
          {isEn ? "Home" : "الرئيسية"}
        </Link>
        <span>/</span>
        <Link href="/outfits" className="hover:text-[#141414]">
          {t("navOutfits")}
        </Link>
        <span>/</span>
        <span className="font-bold text-[#141414] truncate">{displayTitle}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Start Sticky Lookbook Image & Store Policies */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
          <div className="aspect-[4/5] rounded-3xl overflow-hidden bg-[#F2EEE8] border border-[#E6E0D6] relative shadow-sm">
            <img
              src={outfit.imageUrl}
              alt={displayTitle}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 backdrop-blur-sm text-white text-xs font-extrabold">
                <Layers className="w-3.5 h-3.5 text-[#D99B52]" />
                <span>
                  {t("outfitPiecesCount", { count: outfit.activePiecesCount })}
                </span>
              </span>

              {liveSavingsPct > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#A45A45] text-white text-xs font-extrabold shadow">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t("outfitSavePct", { pct: liveSavingsPct })}
                </span>
              )}
            </div>
          </div>

          {/* Vendor Card */}
          <div className="bg-white rounded-2xl border border-[#E6E0D6] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Link
                href={`/brand/${encodeRouteSlug(outfit.vendor.slug)}`}
                className="flex items-center gap-3 group"
              >
                <img
                  src={outfit.vendor.logoUrl}
                  alt={displayVendor}
                  width={44}
                  height={44}
                  loading="lazy"
                  decoding="async"
                  className="w-11 h-11 rounded-xl border border-stone-200 object-cover"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm text-[#141414] group-hover:text-[#A45A45] transition">
                      {displayVendor}
                    </span>
                    {outfit.vendor.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                    )}
                  </div>
                  <span className="text-[11px] text-stone-500 flex items-center gap-1">
                    <Store className="w-3 h-3" />
                    {isEn ? "Visit store collection" : "زيارة كل منتجات المتجر"}
                  </span>
                </div>
              </Link>

              <Link
                href={`/brand/${encodeRouteSlug(outfit.vendor.slug)}`}
                className="text-xs font-extrabold text-[#A45A45] hover:underline shrink-0"
              >
                {t("visitStoreLink")}
              </Link>
            </div>

            <div className="pt-2.5 border-t border-stone-100 space-y-1.5 text-xs text-stone-600">
              {outfit.vendor.freeShippingThreshold && (
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    {isEn
                      ? `Free shipping on orders above ${formatEGP(
                          outfit.vendor.freeShippingThreshold,
                          locale
                        )}`
                      : `شحن مجاني للطلبات فوق ${formatEGP(
                          outfit.vendor.freeShippingThreshold,
                          locale
                        )}`}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
                <span>{displayPolicy}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right/End Look Details + Piece Configurators + Bundle CTA */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t("outfitBadgeLabel")}</span>
            </span>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
              {displayTitle}
            </h1>

            {displayDesc && (
              <p className="text-sm text-stone-600 leading-relaxed">
                {displayDesc}
              </p>
            )}

            <div className="flex flex-wrap items-baseline gap-3 pt-1">
              <span className="text-3xl font-extrabold text-[#141414]">
                {formatEGP(liveEffectiveBundlePrice, locale)}
              </span>
              {liveSavings > 0 && (
                <>
                  <span className="text-base text-stone-400 line-through font-bold">
                    {formatEGP(liveIndividualTotal, locale)}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                    {isEn
                      ? `You save ${formatEGP(liveSavings, locale)} (${liveSavingsPct}% off)`
                      : `توفر ${formatEGP(liveSavings, locale)} (خصم ${liveSavingsPct}%)`}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Smart Fit Finder Global Strip */}
          {firstMultiSizeItem && (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#141414]">
                  <Sparkles className="w-4 h-4 text-[#A45A45]" />
                  <span>
                    {savedFitProfile
                      ? isEn
                        ? "Smart Fit profile active across all pieces"
                        : "حاسبة المقاس الذكية مفعّلة على جميع قطع الطقم"
                      : isEn
                      ? "Unsure about your sizes for this outfit?"
                      : "محتار في مقاسات قطع الطقم؟"}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {savedFitProfile
                    ? isEn
                      ? `Measurements saved (${savedFitProfile.heightCm} cm · ${savedFitProfile.weightKg} kg) — recommendations adapt per piece.`
                      : `بياناتك محفوظة (${savedFitProfile.heightCm} سم · ${savedFitProfile.weightKg} كجم) — المقاسات المقترحة محدّثة لكل قطعة.`
                    : isEn
                    ? "Enter your height and weight once to auto-suggest the best size for every piece."
                    : "أدخل طولك ووزنك مرة واحدة لاختيار أنسب مقاس لكل قطعة في الطقم تلقائياً."}
                </p>
              </div>

              <button
                suppressHydrationWarning
                type="button"
                onClick={() =>
                  setFitModalProductId(firstMultiSizeItem.product.id)
                }
                className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D99B52]" />
                <span>
                  {savedFitProfile
                    ? isEn
                      ? "Edit My Fit"
                      : "تعديل مقاسي"
                    : isEn
                    ? "Find My Size"
                    : "اعرف مقاسك بالظبط"}
                </span>
              </button>
            </div>
          )}

          {!outfit.isAvailable && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">
                  {isEn
                    ? "One or more pieces in this outfit are currently out of stock"
                    : "قطعة أو أكثر في هذا الطقم غير متوفرة حالياً في المخزون"}
                </p>
                <p className="text-xs mt-0.5">
                  {isEn
                    ? "You can inspect individual pieces below, or check back once restocked."
                    : "يمكنك معاينة كل قطعة على حدة أدناه حتى تتوفر الكمية مجدداً."}
                </p>
              </div>
            </div>
          )}

          {/* Included Outfit Pieces Configurator */}
          <div className="space-y-4">
            <h2 className="text-base font-extrabold text-[#141414]">
              {isEn
                ? `Choose Size & Color for Each Piece (${outfit.items.length})`
                : `اختر المقاس واللون لكل قطعة في الطقم (${outfit.items.length} قطع)`}
            </h2>

            {selectedPieceSummaries.map(
              ({ item, chosenVariant, unitPrice, inStock }, idx) => {
                const { variants, colors } = item.product;
                const { isSingleVariant } = getDistinctVariantsInfo(variants);
                const pieceTitle = localize(
                  item.product.title,
                  item.product.titleEn
                );
                const pieceCategory = localize(
                  item.product.category.name,
                  item.product.category.nameEn
                );
                const pieceFit = fitByProductId.get(item.product.id);

                // Determine selected color's variants ordered cleanly by PRODUCT_SIZES
                const activeColorName =
                  chosenVariant?.colorName ?? colors[0]?.colorName ?? "";
                const variantsForActiveColor = variants.filter(
                  (v) => v.colorName === activeColorName
                );
                const orderedColorSizes = PRODUCT_SIZES.flatMap((sz) => {
                  const found = variantsForActiveColor.find(
                    (v) => v.size === sz
                  );
                  return found ? [found] : [];
                });

                const pieceImageUrl =
                  (chosenVariant &&
                    item.product.images.find(
                      (img) => img.variantId === chosenVariant.id
                    )?.imageUrl) ??
                  colors.find((c) => c.colorName === activeColorName)
                    ?.imageUrl ??
                  item.product.images[0]?.imageUrl ??
                  `/api/garment-svg?type=tee&color=%2318181B`;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-4 transition ${
                      !inStock
                        ? "border-amber-300 bg-amber-50/30"
                        : "border-[#E6E0D6]"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <Link
                        href={`/product/${encodeRouteSlug(item.product.slug)}`}
                        className="w-20 h-24 rounded-xl overflow-hidden bg-[#F2EEE8] border border-stone-200 shrink-0 relative"
                      >
                        <img
                          src={pieceImageUrl}
                          alt={pieceTitle}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 start-1 w-5 h-5 rounded-full bg-[#141414]/85 text-white text-[10px] font-extrabold flex items-center justify-center">
                          {idx + 1}
                        </span>
                      </Link>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-stone-500">
                            {pieceCategory}
                          </span>
                          <span className="text-sm font-extrabold text-[#141414]">
                            {formatEGP(unitPrice, locale)}
                          </span>
                        </div>

                        <Link
                          href={`/product/${encodeRouteSlug(item.product.slug)}`}
                          className="block font-extrabold text-sm sm:text-base text-[#141414] hover:text-[#A45A45] transition"
                        >
                          {pieceTitle}
                        </Link>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          {chosenVariant && (
                            <span className="inline-flex items-center gap-1.5 text-stone-600 font-semibold">
                              <span
                                className="w-3 h-3 rounded-full border border-stone-300"
                                style={{ backgroundColor: chosenVariant.colorHex }}
                              />
                              <span>{chosenVariant.colorName}</span>
                            </span>
                          )}
                          {inStock && chosenVariant ? (
                            <span className="text-emerald-700 font-bold">
                              ·{" "}
                              {chosenVariant.stockQuantity <= 3
                                ? isEn
                                  ? `Only ${chosenVariant.stockQuantity} left`
                                  : `متبقي ${chosenVariant.stockQuantity} فقط`
                                : isEn
                                ? "In stock"
                                : "متاح"}
                            </span>
                          ) : (
                            <span className="text-red-600 font-bold">
                              · {isEn ? "Out of stock" : "غير متوفر حالياً"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Variant Selection Controls */}
                    {isSingleVariant ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2 font-bold text-[#141414]">
                          <Check className="w-4 h-4 text-emerald-700" />
                          <span>
                            {isEn
                              ? `Auto-selected (${chosenVariant?.colorName ?? ""} · Size ${
                                  chosenVariant?.size ?? "One Size"
                                })`
                              : `تم الاختيار تلقائياً (${chosenVariant?.colorName ?? ""} · مقاس ${
                                  chosenVariant?.size ?? "موحد"
                                })`}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[10px]">
                          {isEn ? "Single Variant" : "متغير واحد جاهز"}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-2 border-t border-stone-100">
                        {/* Color Swatches */}
                        {colors.length > 1 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-stone-500">
                              {isEn ? "Color:" : "اللون:"}
                            </span>
                            {colors.map((c) => {
                              const selected = c.colorName === activeColorName;
                              const colorHasStock = variants.some(
                                (v) =>
                                  v.colorName === c.colorName &&
                                  v.stockQuantity > 0
                              );
                              return (
                                <button
                                  suppressHydrationWarning
                                  key={c.colorName}
                                  type="button"
                                  onClick={() =>
                                    handleSelectColor(item, c.colorName)
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold transition cursor-pointer ${
                                    selected
                                      ? "border-[#141414] bg-[#141414] text-white"
                                      : "border-[#E6E0D6] bg-[#FAF8F5] text-stone-700 hover:border-[#141414]"
                                  } ${!colorHasStock ? "opacity-50" : ""}`}
                                >
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/60"
                                    style={{ backgroundColor: c.colorHex }}
                                  />
                                  <span>{c.colorName}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Smart Fit Note per Piece */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-stone-500">
                            {isEn ? "Size:" : "المقاس:"}
                          </span>
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() =>
                              setFitModalProductId(item.product.id)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A45A45] hover:underline cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>
                              {pieceFit
                                ? isEn
                                  ? `Fit Match: ${pieceFit.recommendedSize} (${pieceFit.confidence}%)`
                                  : `المقاس المقترح: ${pieceFit.recommendedSize} (${pieceFit.confidence}%)`
                                : isEn
                                ? "Calculate Fit"
                                : "احسب مقاسك للقطعة"}
                            </span>
                          </button>
                        </div>

                        {/* Size Pills */}
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {orderedColorSizes.map((variant) => {
                            const out = variant.stockQuantity <= 0;
                            const isSelected = chosenVariant?.id === variant.id;
                            const isRecommended =
                              pieceFit?.recommendedSize === variant.size && !out;

                            return (
                              <button
                                suppressHydrationWarning
                                key={variant.id}
                                type="button"
                                disabled={out}
                                onClick={() =>
                                  handleSelectVariant(
                                    item.product.id,
                                    variant.id
                                  )
                                }
                                className={`relative py-2 px-2 rounded-xl border text-xs font-extrabold transition ${
                                  out
                                    ? "bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed line-through"
                                    : isSelected
                                    ? "bg-[#141414] text-white border-[#141414] cursor-pointer"
                                    : isRecommended
                                    ? "bg-amber-50/80 text-[#141414] border-[#A45A45] hover:border-[#141414] cursor-pointer"
                                    : "bg-white text-[#141414] border-[#E6E0D6] hover:border-[#141414] cursor-pointer"
                                }`}
                              >
                                <span>{variant.size}</span>
                                {isRecommended && !isSelected && (
                                  <span
                                    title={
                                      isEn
                                        ? "Smart Fit Pick"
                                        : "مقترح بمقاسك"
                                    }
                                    className="absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-[#A45A45] text-white flex items-center justify-center"
                                  >
                                    <Sparkles className="w-2.5 h-2.5" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {pieceFit && pieceFit.reasons.length > 0 && (
                          <p className="text-[11px] text-stone-600 bg-[#FAF8F5] rounded-xl px-3 py-2 border border-[#E6E0D6]/70">
                            <span className="font-bold text-[#A45A45]">
                              {isEn ? "Smart Fit:" : "ترشيح المقاس:"}{" "}
                            </span>
                            {pieceFit.reasons[0]}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
            )}
          </div>

          {/* Complete Bundle Purchase Card */}
          <div className="rounded-3xl bg-white border-2 border-[#141414] p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-stone-500 block">
                  {isEn
                    ? `Complete ${outfit.items.length}-Piece Bundle Price`
                    : `سعر الطقم الكامل (${outfit.items.length} قطع)`}
                </span>
                <div className="flex items-baseline gap-2.5 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
                    {formatEGP(liveEffectiveBundlePrice, locale)}
                  </span>
                  {liveSavings > 0 && (
                    <span className="text-sm text-stone-400 line-through font-bold">
                      {formatEGP(liveIndividualTotal, locale)}
                    </span>
                  )}
                </div>
              </div>

              {liveSavings > 0 && (
                <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold">
                  {isEn
                    ? `Instant Savings: ${formatEGP(liveSavings, locale)}`
                    : `وفّرت: ${formatEGP(liveSavings, locale)}`}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                suppressHydrationWarning
                type="button"
                disabled={!canAddCompleteOutfit}
                onClick={handleAddCompleteOutfit}
                className="flex-1 py-4 px-6 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:bg-stone-300 disabled:text-stone-600 disabled:cursor-not-allowed transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {isEn
                    ? `Add Outfit to Bag (${formatEGP(
                        liveEffectiveBundlePrice,
                        locale
                      )})`
                    : `إضافة الطقم للسلة (${formatEGP(
                        liveEffectiveBundlePrice,
                        locale
                      )})`}
                </span>
              </button>

              {(addedSetsThisVisit > 0 || cartCount > 0) && (
                <Link
                  href="/cart"
                  className="py-4 px-6 rounded-full border-2 border-[#141414] text-[#141414] font-extrabold text-sm hover:bg-[#141414] hover:text-white transition flex items-center justify-center gap-2 shrink-0"
                >
                  <span>{isEn ? "View Bag" : "عرض الحقيبة"}</span>
                  <ForwardArrow className="w-4 h-4" />
                </Link>
              )}
            </div>

            {addedSetsThisVisit > 0 && (
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  {isEn
                    ? `Added to bag (${addedSetsThisVisit}). Need another size combination? Adjust sizes above and click again!`
                    : `تمت إضافة الطقم للحقيبة (${addedSetsThisVisit}). يمكنك اختيار مقاسات أخرى لإضافة طقم ثانٍ منفصل!`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smart Fit Finder Modal for Outfit Pieces */}
      {modalItem && (
        <SmartFitFinderModal
          onClose={() => setFitModalProductId(null)}
          initialProfile={savedFitProfile}
          product={{
            title: modalItem.product.title,
            description: modalItem.product.description,
            categorySlug: modalItem.product.category.slug,
            sizeChartJson: modalItem.product.sizeChartJson,
            variants: modalItem.product.variants,
            reviews: modalItem.product.reviews,
          }}
          onApplySize={(size) => {
            const currentId = selections[modalItem.product.id];
            const currentVar = modalItem.product.variants.find(
              (v) => v.id === currentId
            );
            const matchInColor =
              currentVar &&
              modalItem.product.variants.find(
                (v) =>
                  v.colorName === currentVar.colorName &&
                  v.size === size &&
                  v.stockQuantity > 0
              );
            const fallback = modalItem.product.variants.find(
              (v) => v.size === size && v.stockQuantity > 0
            );
            const picked = matchInColor ?? fallback;
            if (picked) {
              handleSelectVariant(modalItem.product.id, picked.id);
            }
          }}
          onSaveProfile={handleSaveFitProfile}
        />
      )}
    </div>
  );
}
