"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  BadgeCheck,
  Check,
  Heart,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Truck,
  X,
} from "lucide-react";
import type { FitFeedback, ProductSize } from "@prisma/client";
import type { ProductGender } from "@/lib/gender";
import { encodeRouteSlug } from "@/lib/slugs";
import {
  FIT_FEEDBACK_LABELS,
  FIT_FEEDBACK_LABELS_EN,
  PRODUCT_SIZES,
  formatEGP,
  localizeRecordLabel,
} from "@/lib/constants";
import { calculateSmartFit, type FitProfile } from "@/lib/fit-finder";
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

export interface ProductDetailData {
  id: string;
  title: string;
  titleEn?: string | null;
  slug: string;
  gender?: ProductGender;
  description: string;
  descriptionEn?: string | null;
  basePrice: number;
  sizeChartJson: string;
  category: { id: string; name: string; nameEn?: string | null; slug: string };
  vendor: {
    id: string;
    storeName: string;
    storeNameEn?: string | null;
    slug: string;
    logoUrl: string;
    bio: string;
    bioEn?: string | null;
    returnPolicy: string;
    returnPolicyEn?: string | null;
    freeShippingThreshold: number | null;
    isVerified: boolean;
  };
  variants: {
    id: string;
    size: ProductSize;
    colorName: string;
    colorHex: string;
    sku: string;
    stockQuantity: number;
    priceOverride: number | null;
  }[];
  images: {
    id: string;
    variantId: string | null;
    imageUrl: string;
    sortOrder: number;
  }[];
  reviews: {
    id: string;
    rating: number;
    fitFeedback: FitFeedback;
    comment: string;
    createdAt: string;
    customer: { id: string; name: string };
  }[];
  averageRating: number;
  reviewCount: number;
  fitSummary: {
    total: number;
    runsSmallPct: number;
    trueToSizePct: number;
    runsLargePct: number;
  };
  brandStats: {
    averageRating: number;
    reviewCount: number;
  };
}

function pickRepresentativeSizeMap(
  variants: ProductDetailData["variants"]
): Map<ProductSize, ProductDetailData["variants"][number]> {
  const bySize = new Map<ProductSize, ProductDetailData["variants"][number]>();
  for (const v of variants) {
    const existing = bySize.get(v.size);
    if (!existing || v.stockQuantity > existing.stockQuantity) {
      bySize.set(v.size, v);
    }
  }
  return bySize;
}

function resolveNextSelectedSize(
  prevSize: ProductSize,
  variants: ProductDetailData["variants"]
): ProductSize {
  const bySize = pickRepresentativeSizeMap(variants);
  const current = bySize.get(prevSize);
  if (current && current.stockQuantity > 0) {
    return prevSize;
  }
  const firstInStock = variants.find((v) => v.stockQuantity > 0);
  if (firstInStock) return firstInStock.size;
  return current ? prevSize : variants[0]?.size ?? prevSize;
}

export function ProductDetailClient({
  initialProduct,
}: {
  initialProduct: ProductDetailData;
}) {
  const { user, addToCart, wishlistIds, toggleWishlist, showToast } =
    useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const [product, setProduct] = useState(initialProduct);

  // One representative variant per size (prefer highest available stock)
  const sizeVariants = useMemo(() => {
    const bySize = pickRepresentativeSizeMap(product.variants);
    return PRODUCT_SIZES.filter((sz) => bySize.has(sz)).map(
      (sz) => bySize.get(sz)!
    );
  }, [product.variants]);

  // Pick initial in-stock size if available
  const [selectedSize, setSelectedSize] = useState<ProductSize>(() => {
    const firstInStock = product.variants.find((v) => v.stockQuantity > 0);
    return firstInStock?.size ?? product.variants[0]?.size ?? "M";
  });

  const applyLiveProduct = useCallback((nextProduct: ProductDetailData) => {
    setProduct(nextProduct);
    setSelectedSize((prevSize) =>
      resolveNextSelectedSize(prevSize, nextProduct.variants)
    );
  }, []);

  // Keep local state in sync when server RSC props update across client navigations
  const prevInitialRef = useRef(initialProduct);
  useEffect(() => {
    if (prevInitialRef.current === initialProduct) return;
    prevInitialRef.current = initialProduct;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        applyLiveProduct(initialProduct);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialProduct, applyLiveProduct]);

  // Bypass Next.js Client Router Cache and bfcache so restocks appear immediately
  useEffect(() => {
    let activeController: AbortController | null = null;
    let disposed = false;
    const encodedSlug = encodeRouteSlug(initialProduct.slug);

    const syncLiveProduct = () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      fetch(`/api/products/${encodedSlug}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload: { product?: ProductDetailData } | null) => {
          if (disposed || controller.signal.aborted || !payload?.product) return;
          applyLiveProduct(payload.product);
        })
        .catch(() => {
          // Ignore abort / transient offline fetch; SSR initialProduct stays active
        });
    };

    syncLiveProduct();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncLiveProduct();
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        syncLiveProduct();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      disposed = true;
      activeController?.abort();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [initialProduct.slug, applyLiveProduct]);

  // Deduplicated product gallery
  const galleryImages = useMemo(() => {
    const urls = Array.from(new Set(product.images.map((i) => i.imageUrl)));
    return urls;
  }, [product.images]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [fitFinderOpen, setFitFinderOpen] = useState(false);

  useEffect(() => {
    if (!sizeChartOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSizeChartOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sizeChartOpen]);
  const [savedFitProfile, setSavedFitProfile] = useState<FitProfile | null>(
    null
  );

  // Hydrate saved Smart Fit profile cleanly after mount (hydration-safe)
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
          setSavedFitProfile({
            heightCm: parsed.heightCm,
            weightKg: parsed.weightKg,
            fitPreference: parsed.fitPreference,
            bodyBuild:
              parsed.bodyBuild === "SLIM" ||
              parsed.bodyBuild === "AVERAGE" ||
              parsed.bodyBuild === "BROAD"
                ? parsed.bodyBuild
                : "AVERAGE",
          });
        }
      } catch {
        // ignore malformed storage
      }
    });
  }, []);

  const handleSaveFitProfile = (profile: FitProfile | null) => {
    setSavedFitProfile(profile);
    try {
      if (profile) {
        localStorage.setItem(FIT_PROFILE_STORAGE_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(FIT_PROFILE_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const displayTitle = localize(product.title, product.titleEn);
  const displayDesc = localize(product.description, product.descriptionEn);
  const displayCat = localize(product.category.name, product.category.nameEn);
  const displayVendor = localize(
    product.vendor.storeName,
    product.vendor.storeNameEn
  );
  const displayPolicy = localize(
    product.vendor.returnPolicy,
    product.vendor.returnPolicyEn
  );

  const autoFitResult = useMemo(() => {
    if (!savedFitProfile) return null;
    return calculateSmartFit(
      savedFitProfile,
      {
        title: product.title,
        description: product.description,
        categorySlug: product.category.slug,
        sizeChartJson: product.sizeChartJson,
        variants: product.variants,
        reviews: product.reviews,
      },
      "",
      locale
    );
  }, [savedFitProfile, product, locale]);

  const syncedFitSizeRef = useRef<ProductSize | null>(null);
  useEffect(() => {
    if (
      autoFitResult?.recommendedSize &&
      syncedFitSizeRef.current !== autoFitResult.recommendedSize
    ) {
      syncedFitSizeRef.current = autoFitResult.recommendedSize;
      VisitorAffinityTracker.recordPreferredSize(autoFitResult.recommendedSize);
    }
  }, [autoFitResult?.recommendedSize]);

  // Review submission state
  const [rating, setRating] = useState(5);
  const [fitFeedback, setFitFeedback] = useState<FitFeedback>("TRUE_TO_SIZE");
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const selectedVariant =
    sizeVariants.find((v) => v.size === selectedSize) ?? null;

  const activePrice =
    selectedVariant?.priceOverride ?? product.basePrice;

  const isWishlisted = wishlistIds.includes(product.id);

  const sizeChart = useMemo(() => {
    try {
      return JSON.parse(product.sizeChartJson) as {
        unit?: string;
        headers: string[];
        rows: string[][];
      };
    } catch {
      return {
        unit: isEn ? "cm" : "سم",
        headers: isEn
          ? ["Size", "Chest", "Length"]
          : ["المقاس", "العرض", "الطول"],
        rows: [
          ["S", "108", "68"],
          ["M", "114", "71"],
          ["L", "120", "74"],
          ["XL", "126", "77"],
        ],
      };
    }
  }, [product.sizeChartJson, isEn]);

  const handleAddToCart = () => {
    if (!selectedVariant || selectedVariant.stockQuantity <= 0) {
      showToast(
        isEn ? "This size is currently out of stock" : "هذا المقاس غير متوفر حالياً",
        "error"
      );
      return;
    }
    const tags = inferStyleTagsFromText(
      `${product.title} ${product.description}`,
      product.category.slug
    );
    VisitorAffinityTracker.recordAddToCart(
      tags,
      inferPriceTierFromPrice(activePrice),
      selectedVariant.size,
      product.gender
    );
    addToCart(selectedVariant.id, 1);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast(
        isEn ? "Please sign in to submit a review" : "يرجى تسجيل الدخول لإرسال التقييم",
        "error"
      );
      return;
    }
    setSubmittingReview(true);
    try {
      const encodedSlug = encodeRouteSlug(product.slug);
      const res = await fetch(`/api/products/${encodedSlug}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, fitFeedback, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to submit review" : "تعذر إرسال التقييم"),
          "error"
        );
        return;
      }

      const refreshed = await fetch(`/api/products/${encodedSlug}`, {
        cache: "no-store",
      });
      if (refreshed.ok) {
        const refreshedData = await refreshed.json();
        if (refreshedData?.product) {
          applyLiveProduct(refreshedData.product);
        }
      }
      setComment("");
      showToast(
        isEn
          ? "Thank you! Your rating and fit feedback have been added."
          : "شكراً لمشاركتك! تم إضافة تقييمك وملاحظات المقاس."
      );
    } catch {
      showToast(
        isEn
          ? "An error occurred while posting your review"
          : "حدث خطأ أثناء إرسال التقييم",
        "error"
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const activeImageSrc =
    galleryImages[activeImageIdx] ??
    galleryImages[0] ??
    "/api/garment-svg?type=tee&color=%2318181B";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-stone-500 mb-6">
        <Link href="/" className="hover:text-[#141414]">
          {isEn ? "Home" : "الرئيسية"}
        </Link>
        <span>/</span>
        <Link
          href={`/shop?category=${product.category.slug}`}
          className="hover:text-[#141414]"
        >
          {displayCat}
        </Link>
        <span>/</span>
        <span className="text-[#141414] font-semibold truncate">
          {displayTitle}
        </span>
      </nav>

      {/* Main Product Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-[4/5] rounded-3xl overflow-hidden bg-[#F2EEE8] border border-[#E6E0D6] relative">
            <img
              src={activeImageSrc}
              alt={displayTitle}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="w-full h-full object-cover"
            />
          </div>

          {galleryImages.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {galleryImages.map((url, idx) => (
                <button
                  suppressHydrationWarning
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`w-20 h-24 rounded-xl overflow-hidden border-2 transition cursor-pointer shrink-0 ${
                    activeImageIdx === idx
                      ? "border-[#141414]"
                      : "border-[#E6E0D6] opacity-75 hover:opacity-100"
                  }`}
                >
                  <img
                    src={url}
                    alt={`${displayTitle} ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info & Interactive Variant Selectors */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/brand/${encodeRouteSlug(product.vendor.slug)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] transition"
              >
                <span>{displayVendor}</span>
                {product.vendor.isVerified && (
                  <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                )}
              </Link>

              {product.reviewCount > 0 && (
                <div className="inline-flex items-center gap-1 text-xs font-bold">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>{product.averageRating.toFixed(1)}</span>
                  <span className="text-stone-500 font-normal">
                    {isEn
                      ? `(${product.reviewCount} reviews)`
                      : `(${product.reviewCount} تقييم)`}
                  </span>
                </div>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414] leading-snug">
              {displayTitle}
            </h1>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
                {formatEGP(activePrice, locale)}
              </span>
              {selectedVariant && (
                <span className="text-xs text-stone-500">
                  SKU: {selectedVariant.sku}
                </span>
              )}
            </div>

            <p className="text-sm text-stone-600 leading-relaxed pt-1">
              {displayDesc}
            </p>
          </div>

          {/* Size Selector + Out-of-Stock Guards + Smart Fit Finder + Size Chart */}
          <div className="space-y-3 pt-4 border-t border-[#E6E0D6]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-500">
                {isEn ? "Select Size:" : "اختر المقاس:"}
              </span>
              <div className="flex items-center gap-3">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setFitFinderOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D99B52]" />
                  <span>
                    {isEn ? "Smart Fit Finder" : "اعرف مقاسك بالظبط"}
                  </span>
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setSizeChartOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A45A45] hover:underline cursor-pointer"
                >
                  <Ruler className="w-4 h-4" />
                  <span>{isEn ? "Size Chart" : "جدول المقاسات"}</span>
                </button>
              </div>
            </div>

            {/* Auto-recommendation pill when user has a saved Fit Profile */}
            {autoFitResult && (
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#A45A45] shrink-0" />
                  <span className="font-bold text-stone-700">
                    {isEn
                      ? "Your recommended size:"
                      : "مقاسك المقترح للقطعة دي:"}
                  </span>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      if (autoFitResult.isAvailableInSelectedColor) {
                        setSelectedSize(autoFitResult.recommendedSize);
                      } else {
                        setFitFinderOpen(true);
                      }
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-[#141414] text-white font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
                  >
                    {autoFitResult.recommendedSize}
                  </button>
                  <span className="text-[11px] text-emerald-800 font-bold">
                    {isEn
                      ? `(${autoFitResult.confidence}% match${
                          !autoFitResult.isAvailableInSelectedColor
                            ? " · Out of Stock"
                            : ""
                        })`
                      : `(${autoFitResult.confidence}% تطابق${
                          !autoFitResult.isAvailableInSelectedColor
                            ? " · غير متاح حالياً"
                            : ""
                        })`}
                  </span>
                </div>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setFitFinderOpen(true)}
                  className="text-[11px] font-bold text-[#A45A45] hover:underline cursor-pointer"
                >
                  {isEn ? "(Edit profile)" : "(تعديل بياناتك)"}
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {sizeVariants.map((variant) => {
                const sz = variant.size;
                const isOutOfStock = variant.stockQuantity <= 0;
                const isSelected = selectedSize === sz;
                const isRecommended =
                  autoFitResult?.recommendedSize === sz && !isOutOfStock;
                return (
                  <button
                    suppressHydrationWarning
                    key={sz}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setSelectedSize(sz)}
                    className={`relative py-2.5 px-2 rounded-xl border text-center transition ${
                      isOutOfStock
                        ? "bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed line-through"
                        : isSelected
                        ? "bg-[#141414] text-white border-[#141414] cursor-pointer"
                        : isRecommended
                        ? "bg-amber-50/70 text-[#141414] border-[#A45A45] hover:border-[#141414] cursor-pointer"
                        : "bg-white text-[#141414] border-[#E6E0D6] hover:border-[#141414] cursor-pointer"
                    }`}
                  >
                    {isRecommended && (
                      <span className="absolute -top-2 start-1.5 px-1.5 py-0.2 rounded-full bg-[#A45A45] text-white text-[9px] font-extrabold">
                        {isEn ? "Best" : "الأنسب"}
                      </span>
                    )}
                    <span className="block text-sm font-extrabold">{sz}</span>
                    <span className="block text-[10px] mt-0.5">
                      {isOutOfStock
                        ? isEn
                          ? "Out of Stock"
                          : "نفدت الكمية"
                        : variant.stockQuantity <= 3
                        ? isEn
                          ? `${variant.stockQuantity} left`
                          : `متبقي ${variant.stockQuantity}`
                        : isEn
                        ? "In Stock"
                        : "متوفر"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CTA Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              suppressHydrationWarning
              type="button"
              disabled={!selectedVariant || selectedVariant.stockQuantity <= 0}
              onClick={handleAddToCart}
              className="flex-1 py-4 px-6 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:bg-stone-300 disabled:cursor-not-allowed transition inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {!selectedVariant || selectedVariant.stockQuantity <= 0
                  ? isEn
                    ? "Out of Stock"
                    : "نفدت الكمية"
                  : isEn
                  ? "Add to Shopping Bag"
                  : "أضف إلى حقيبة التسوق"}
              </span>
            </button>

            <button
              suppressHydrationWarning
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={isEn ? "Wishlist" : "المفضلة"}
              className={`w-14 h-14 rounded-full border flex items-center justify-center transition cursor-pointer ${
                isWishlisted
                  ? "bg-[#A45A45]/10 border-[#A45A45] text-[#A45A45]"
                  : "bg-white border-[#E6E0D6] text-[#141414] hover:border-[#141414]"
              }`}
            >
              <Heart
                className={`w-5 h-5 ${isWishlisted ? "fill-[#A45A45]" : ""}`}
              />
            </button>
          </div>

          {/* Dedicated Brand Card */}
          <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={product.vendor.logoUrl}
                  alt={displayVendor}
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  className="w-12 h-12 rounded-xl border border-stone-200 object-cover"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-sm">{displayVendor}</h3>
                    {product.vendor.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-stone-500 mt-0.5">
                    {product.brandStats.reviewCount > 0 ? (
                      <>
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span className="font-bold text-[#141414]">
                          {product.brandStats.averageRating.toFixed(1)}
                        </span>
                        <span>
                          {isEn ? "Store rating" : "تقييم المتجر العام"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#A45A45]" />
                        <span className="font-extrabold text-[#A45A45]">
                          {isEn ? "New Brand" : "براند جديد"}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <Link
                href={`/brand/${encodeRouteSlug(product.vendor.slug)}`}
                className="px-4 py-2 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] transition inline-flex items-center gap-1.5"
              >
                <Store className="w-3.5 h-3.5" />
                <span>{isEn ? "Visit Store" : "زيارة المتجر"}</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-stone-100 text-xs text-stone-600">
              <div className="flex items-start gap-2">
                <Truck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  {product.vendor.freeShippingThreshold
                    ? isEn
                      ? `Free shipping on orders of ${formatEGP(
                          product.vendor.freeShippingThreshold,
                          locale
                        )}+ from this store.`
                      : `شحن مجاني عند الشراء بـ ${formatEGP(
                          product.vendor.freeShippingThreshold,
                          locale
                        )} فأكثر من هذا المتجر.`
                    : isEn
                    ? "Ships directly to all governorates from store warehouse."
                    : "شحن مباشر للمحافظات من مستودع المتجر."}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#A45A45] shrink-0 mt-0.5" />
                <span>{displayPolicy}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews & Visual Fit Feedback Bar */}
      <section className="mt-16 pt-12 border-t border-[#E6E0D6] grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Fit Summary & Add Review Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">
                {isEn ? "Fit Accuracy Meter" : "مؤشر دقة المقاس"}
              </h2>
              <span className="text-xs font-bold text-stone-500">
                {isEn
                  ? `Based on ${product.fitSummary.total} reviews`
                  : `بناءً على ${product.fitSummary.total} مراجعة`}
              </span>
            </div>

            <div className="space-y-3.5">
              {[
                {
                  label: isEn ? "Runs Small" : "أضيق من المعتاد",
                  pct: product.fitSummary.runsSmallPct,
                  color: "bg-amber-500",
                },
                {
                  label: isEn ? "True to Size" : "مظبوط بالملّي",
                  pct: product.fitSummary.trueToSizePct,
                  color: "bg-emerald-700",
                },
                {
                  label: isEn ? "Runs Large" : "أوسع من المعتاد",
                  pct: product.fitSummary.runsLargePct,
                  color: "bg-sky-700",
                },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{bar.label}</span>
                    <span>{bar.pct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${bar.color} transition-all duration-500`}
                      style={{ width: `${bar.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Submit New Review */}
          <form
            onSubmit={handleSubmitReview}
            className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4"
          >
            <h3 className="text-base font-extrabold">
              {isEn ? "Add Your Review" : "أضف تقييمك للقطعة"}
            </h3>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Overall Rating" : "التقييم العام"}
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    suppressHydrationWarning
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-stone-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "How did it fit?" : "كيف كان المقاس؟"}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  ["RUNS_SMALL", "TRUE_TO_SIZE", "RUNS_LARGE"] as FitFeedback[]
                ).map((fit) => (
                  <button
                    suppressHydrationWarning
                    key={fit}
                    type="button"
                    onClick={() => setFitFeedback(fit)}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                      fitFeedback === fit
                        ? "bg-[#141414] text-white border-[#141414]"
                        : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6]"
                    }`}
                  >
                    {localizeRecordLabel(
                      FIT_FEEDBACK_LABELS,
                      FIT_FEEDBACK_LABELS_EN,
                      fit,
                      locale
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Your feedback on fabric and stitching"
                  : "تعليقك على الخامة والتقفيل"}
              </label>
              <textarea
                suppressHydrationWarning
                rows={3}
                required
                minLength={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  isEn
                    ? "Share how the fabric felt and how it fit..."
                    : "احكي تجربتك مع الخامة والمقاس..."
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <button
              suppressHydrationWarning
              type="submit"
              disabled={submittingReview}
              className="w-full py-3 rounded-full bg-[#141414] text-white font-bold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
            >
              {submittingReview
                ? isEn
                  ? "Publishing..."
                  : "جاري النشر..."
                : isEn
                ? "Post Review"
                : "نشر التقييم"}
            </button>
          </form>
        </div>

        {/* Reviews List */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-xl font-extrabold">
            {isEn
              ? `Buyer Reviews (${product.reviews.length})`
              : `آراء المشترين (${product.reviews.length})`}
          </h2>

          {product.reviews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E6E0D6] p-8 text-center text-sm text-stone-500">
              {isEn
                ? "No reviews yet — be the first to review this item!"
                : "لا توجد تقييمات بعد — كن أول من يقيّم هذه القطعة!"}
            </div>
          ) : (
            <div className="space-y-3">
              {product.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm">
                        {rev.customer.name}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold">
                        <Check className="w-3 h-3" />
                        {localizeRecordLabel(
                          FIT_FEEDBACK_LABELS,
                          FIT_FEEDBACK_LABELS_EN,
                          rev.fitFeedback,
                          locale
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-stone-200"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Smart Fit Finder Modal */}
      {fitFinderOpen && (
        <SmartFitFinderModal
          onClose={() => setFitFinderOpen(false)}
          initialProfile={savedFitProfile}
          product={{
            title: product.title,
            description: product.description,
            categorySlug: product.category.slug,
            sizeChartJson: product.sizeChartJson,
            variants: product.variants,
            reviews: product.reviews,
          }}
          onApplySize={(size) => {
            setSelectedSize(size);
            VisitorAffinityTracker.recordPreferredSize(size);
            showToast(
              isEn
                ? `Selected size ${size} via Smart Fit Finder`
                : `تم اختيار مقاس ${size} بناءً على حاسبة المقاس`
            );
          }}
          onSaveProfile={handleSaveFitProfile}
        />
      )}

      {/* Size Chart Modal */}
      {sizeChartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? "Size Chart" : "جدول المقاسات"}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ruler className="w-5 h-5 text-[#A45A45]" aria-hidden="true" />
                <h3 className="text-lg font-extrabold">
                  {isEn
                    ? `Size Chart (${sizeChart.unit ?? "cm"})`
                    : `جدول المقاسات (${sizeChart.unit ?? "سم"})`}
                </h3>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                aria-label={isEn ? "Close" : "إغلاق"}
                onClick={() => setSizeChartOpen(false)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6]">
                    {sizeChart.headers.map((h) => (
                      <th key={h} className="p-3 font-extrabold text-xs">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sizeChart.rows.map((row, idx) => (
                    <tr
                      key={idx}
                      className="border-b border-stone-100 last:border-0"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`p-3 ${
                            cIdx === 0 ? "font-extrabold" : "text-stone-700"
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-stone-500">
              {isEn
                ? "All garment measurements are approximate (in cm) and may vary by ~1 cm due to natural cotton shrinkage."
                : "جميع القياسات تقريبية بالسنتيمتر وقد تختلف بمقدار ١ سم حسب طبيعة الغسيل والانكماش الطبيعي للقطن."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
