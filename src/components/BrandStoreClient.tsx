"use client";

import React, { useMemo, useState } from "react";
import {
  BadgeCheck,
  ShieldCheck,
  Star,
  Truck,
  AtSign,
} from "lucide-react";
import type { ProductCardDTO } from "@/lib/catalog";
import { PRODUCT_SIZES, formatEGP } from "@/lib/constants";
import { ProductCard } from "@/components/ProductCard";

interface BrandStoreProps {
  brand: {
    id: string;
    storeName: string;
    slug: string;
    logoUrl: string;
    coverUrl: string;
    bio: string;
    returnPolicy: string;
    socialHandle: string | null;
    freeShippingThreshold: number | null;
    isVerified: boolean;
    averageRating: number;
    reviewCount: number;
  };
  products: ProductCardDTO[];
}

export function BrandStoreClient({ brand, products }: BrandStoreProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedSize, setSelectedSize] = useState<string>("ALL");
  const [sort, setSort] = useState<"newest" | "price_asc" | "price_desc">(
    "newest"
  );

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.category.slug, p.category.name);
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [products]);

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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Cover + Brand Identity Card */}
      <section className="rounded-3xl overflow-hidden bg-white border border-[#E6E0D6] shadow-sm">
        <div className="h-44 sm:h-60 w-full bg-[#141414] overflow-hidden relative">
          <img
            src={brand.coverUrl}
            alt={brand.storeName}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 -mt-12 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-end gap-5">
            <img
              src={brand.logoUrl}
              alt={brand.storeName}
              className="w-24 h-24 rounded-2xl border-4 border-white shadow-md bg-white object-cover shrink-0"
            />
            <div className="space-y-1.5 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
                  {brand.storeName}
                </h1>
                {brand.isVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-xs font-bold">
                    <BadgeCheck className="w-4 h-4" />
                    <span>براند موثق</span>
                  </span>
                )}
                {brand.socialHandle && (
                  <span className="inline-flex items-center gap-1 text-xs text-stone-500 font-semibold">
                    <AtSign className="w-3.5 h-3.5" />
                    {brand.socialHandle.replace(/^@/, "")}
                  </span>
                )}
              </div>
              <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
                {brand.bio}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-center">
              <div className="flex items-center justify-center gap-1 font-extrabold text-base">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>{brand.averageRating.toFixed(1)}</span>
              </div>
              <span className="text-[11px] text-stone-500">
                ({brand.reviewCount} تقييم)
              </span>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] text-center">
              <div className="font-extrabold text-base">{products.length}</div>
              <span className="text-[11px] text-stone-500">قطعة متاحة</span>
            </div>
          </div>
        </div>

        {/* Policies Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-6 sm:px-8 py-4 bg-[#FAF8F5] border-t border-[#E6E0D6] text-xs text-stone-700">
          <div className="flex items-center gap-2.5">
            <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {brand.freeShippingThreshold
                ? `شحن مجاني عند طلب بقيمة ${formatEGP(
                    brand.freeShippingThreshold
                  )} أو أكثر من ${brand.storeName}`
                : "الشحن محسوب حسب المحافظة من مستودع البراند"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
            <span>{brand.returnPolicy}</span>
          </div>
        </div>
      </section>

      {/* Filter Bar for Brand Products */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-2xl border border-[#E6E0D6] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button suppressHydrationWarning
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                selectedCategory === "ALL"
                  ? "bg-[#141414] text-white"
                  : "bg-[#FAF8F5] text-stone-700 hover:bg-stone-200"
              }`}
            >
              الكل ({products.length})
            </button>
            {categories.map((cat) => (
              <button suppressHydrationWarning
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
            <select suppressHydrationWarning
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2 text-xs font-bold focus:outline-none"
            >
              <option value="ALL">كل المقاسات</option>
              {PRODUCT_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  مقاس {sz}
                </option>
              ))}
            </select>

            <select suppressHydrationWarning
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as "newest" | "price_asc" | "price_desc")
              }
              className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2 text-xs font-bold focus:outline-none"
            >
              <option value="newest">الأحدث</option>
              <option value="price_asc">الأقل سعراً</option>
              <option value="price_desc">الأعلى سعراً</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
            لا توجد قطع مطابقة للتصفية داخل هذا البراند.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filtered.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
