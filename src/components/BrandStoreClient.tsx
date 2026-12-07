"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { parseSocialHandle } from "@/lib/social";
import type { ProductCardDTO } from "@/lib/catalog";
import type { OutfitDTO } from "@/lib/outfits";
import { PRODUCT_SIZES, formatEGP } from "@/lib/constants";
import { ProductCard } from "@/components/ProductCard";
import { OutfitCard } from "@/components/OutfitCard";
import { useLocale } from "@/components/I18nProvider";
import { VisitorAffinityTracker } from "@/lib/ranking/VisitorAffinityTracker";
import type { StorePriceTier } from "@/lib/ranking/ranking_config";

interface BrandStoreProps {
  brand: {
    id: string;
    storeName: string;
    storeNameEn?: string | null;
    slug: string;
    logoUrl: string;
    coverUrl: string;
    bio: string;
    bioEn?: string | null;
    returnPolicy: string;
    returnPolicyEn?: string | null;
    socialHandle: string | null;
    freeShippingThreshold: number | null;
    isVerified: boolean;
    averageRating: number;
    reviewCount: number;
    primaryStyleTag?: string;
    styleTags?: string[];
    priceTier?: StorePriceTier;
  };
  products: ProductCardDTO[];
  outfits?: OutfitDTO[];
}

export function BrandStoreClient({
  brand,
  products,
  outfits = [],
}: BrandStoreProps) {
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";

  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedSize, setSelectedSize] = useState<string>("ALL");
  const [sort, setSort] = useState<"newest" | "price_asc" | "price_desc">(
    "newest"
  );
  const trackedStoreRef = useRef<string | null>(null);

  useEffect(() => {
    if (trackedStoreRef.current === brand.id) return;
    trackedStoreRef.current = brand.id;
    const tags = brand.styleTags?.length
      ? brand.styleTags
      : [brand.primaryStyleTag ?? "basic"];
    VisitorAffinityTracker.recordStoreView(tags, brand.priceTier);
  }, [brand.id, brand.styleTags, brand.primaryStyleTag, brand.priceTier]);

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; nameEn: string | null }>();
    for (const p of products) {
      map.set(p.category.slug, {
        name: p.category.name,
        nameEn: p.category.nameEn ?? null,
      });
    }
    return Array.from(map.entries()).map(([slug, val]) => ({
      slug,
      name: localize(val.name, val.nameEn),
    }));
  }, [products, localize]);

  const filtered = useMemo(() => {
    let list = [...products];
    if (selectedCategory !== "ALL") {
      list = list.filter((p) => p.category.slug === selectedCategory);
    }
    if (selectedSize !== "ALL") {
      list = list.filter((p) =>
        p.variants.some(
          (v) => v.size === selectedSize && v.stockQuantity > 0
        )
      );
    }
    if (sort === "price_asc") {
      list.sort((a, b) => a.basePrice - b.basePrice);
    } else if (sort === "price_desc") {
      list.sort((a, b) => b.basePrice - a.basePrice);
    }
    return list;
  }, [products, selectedCategory, selectedSize, sort]);

  const storeTitle = localize(brand.storeName, brand.storeNameEn);
  const storeBio = localize(brand.bio, brand.bioEn);
  const storePolicy = localize(brand.returnPolicy, brand.returnPolicyEn);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Cover + Brand Identity Card */}
      <section className="rounded-3xl overflow-hidden bg-white border border-[#E6E0D6] shadow-sm">
        <div className="h-44 sm:h-60 w-full bg-[#141414] overflow-hidden relative">
          <img
            src={brand.coverUrl}
            alt={storeTitle}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 -mt-12 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-end gap-5">
            <img
              src={brand.logoUrl}
              alt={storeTitle}
              width={96}
              height={96}
              loading="eager"
              decoding="async"
              className="w-24 h-24 rounded-2xl border-4 border-white shadow-md bg-white object-cover shrink-0"
            />
            <div className="space-y-1.5 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
                  {storeTitle}
                </h1>
                {brand.isVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-bold">
                    <BadgeCheck className="w-4 h-4" />
                    <span>{isEn ? "Verified Store" : "متجر موثوق"}</span>
                  </span>
                )}
                {(() => {
                  const parsedSocial = parseSocialHandle(brand.socialHandle);
                  if (!parsedSocial) return null;
                  return (
                    <a
                      href={parsedSocial.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="inline-flex items-center gap-1 text-xs text-stone-600 hover:text-[#A45A45] font-semibold underline-offset-4 hover:underline transition"
                    >
                      <span>{parsedSocial.display}</span>
                      <ExternalLink className="w-3 h-3 opacity-75" />
                    </a>
                  );
                })()}
              </div>
              <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
                {storeBio}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {brand.reviewCount > 0 ? (
              <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-center">
                <div className="flex items-center justify-center gap-1 font-extrabold text-base">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>{brand.averageRating.toFixed(1)}</span>
                </div>
                <span className="text-[11px] text-stone-500">
                  {isEn
                    ? `(${brand.reviewCount} reviews)`
                    : `(${brand.reviewCount} تقييم)`}
                </span>
              </div>
            ) : (
              <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-center flex flex-col items-center justify-center">
                <div className="inline-flex items-center gap-1 font-extrabold text-xs sm:text-sm text-[#A45A45]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isEn ? "New Brand" : "براند جديد"}</span>
                </div>
                <span className="text-[11px] text-stone-500 mt-0.5">
                  {isEn ? "No reviews yet" : "لا توجد تقييمات بعد"}
                </span>
              </div>
            )}
            <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-center">
              <div className="font-extrabold text-base">{products.length}</div>
              <span className="text-[11px] text-stone-500">
                {isEn ? "Items" : "قطعة متاحة"}
              </span>
            </div>
          </div>
        </div>

        {/* Policies Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-6 sm:px-8 py-4 bg-[#FAF8F5] border-t border-[#E6E0D6] text-xs text-stone-700">
          <div className="flex items-center gap-2.5">
            <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {brand.freeShippingThreshold
                ? isEn
                  ? `Free shipping on orders of ${formatEGP(
                      brand.freeShippingThreshold,
                      locale
                    )} or more from ${storeTitle}`
                  : `شحن مجاني عند طلب بقيمة ${formatEGP(
                      brand.freeShippingThreshold,
                      locale
                    )} أو أكثر من ${storeTitle}`
                : isEn
                ? "Shipping calculated by governorate directly from this store's warehouse"
                : "الشحن محسوب حسب المحافظة من مستودع المتجر"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
            <span>{storePolicy}</span>
          </div>
        </div>
      </section>

      {/* Curated Outfits by This Brand */}
      {outfits.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#A45A45]" />
              <h2 className="text-xl font-extrabold text-[#141414]">
                {t("outfitStoreLooksHeading", { store: storeTitle })}
              </h2>
            </div>
            <span className="text-xs font-bold text-stone-500">
              {isEn
                ? `${outfits.length} complete looks`
                : `${outfits.length} إطلالة منسّقة`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {outfits.map((outfit, idx) => (
              <OutfitCard key={outfit.id} outfit={outfit} priority={idx < 3} />
            ))}
          </div>
        </section>
      )}

      {/* Filter Bar for Brand Products */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-2xl border border-[#E6E0D6] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                selectedCategory === "ALL"
                  ? "bg-[#141414] text-white"
                  : "bg-[#FAF8F5] text-stone-700 hover:bg-stone-200"
              }`}
            >
              {isEn ? `All (${products.length})` : `الكل (${products.length})`}
            </button>
            {categories.map((cat) => (
              <button
                suppressHydrationWarning
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedCategory === cat.slug
                    ? "bg-[#141414] text-white"
                    : "bg-[#FAF8F5] text-stone-700 hover:bg-stone-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              suppressHydrationWarning
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2 text-xs font-bold focus:outline-none"
            >
              <option value="ALL">
                {isEn ? "All Sizes" : "كل المقاسات"}
              </option>
              {PRODUCT_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {isEn ? `Size ${sz}` : `مقاس ${sz}`}
                </option>
              ))}
            </select>

            <select
              suppressHydrationWarning
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as "newest" | "price_asc" | "price_desc")
              }
              className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2 text-xs font-bold focus:outline-none"
            >
              <option value="newest">{isEn ? "Newest" : "الأحدث"}</option>
              <option value="price_asc">
                {isEn ? "Price: Low to High" : "الأقل سعراً"}
              </option>
              <option value="price_desc">
                {isEn ? "Price: High to Low" : "الأعلى سعراً"}
              </option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center text-sm text-stone-500">
            {isEn
              ? "No products match the selected filter inside this store."
              : "لا توجد قطع متاحة بهذا التحديد داخل المتجر حالياً."}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filtered.map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                priority={outfits.length === 0 && idx < 3}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
