"use client";

import React from "react";
import Link from "next/link";
import { BadgeCheck, Heart, Star } from "lucide-react";
import type { ProductCardDTO } from "@/lib/catalog";
import { formatEGP } from "@/lib/constants";
import { encodeRouteSlug } from "@/lib/slugs";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { VisitorAffinityTracker } from "@/lib/ranking/VisitorAffinityTracker";
import {
  inferPriceTierFromPrice,
  inferStyleTagsFromText,
} from "@/lib/ranking/ranking_config";

export function ProductCard({
  product,
  priority = false,
}: {
  product: ProductCardDTO;
  priority?: boolean;
}) {
  const { wishlistIds, toggleWishlist } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const trackProductClick = () => {
    const tags = inferStyleTagsFromText(
      `${product.title} ${product.description}`,
      product.category.slug
    );
    VisitorAffinityTracker.recordProductClick(
      tags,
      inferPriceTierFromPrice(product.basePrice),
      product.gender
    );
  };

  const displayImage =
    product.images[0]?.imageUrl ??
    product.colors[0]?.imageUrl ??
    "/api/garment-svg?type=tee&color=%2318181B";

  const isWishlisted = wishlistIds.includes(product.id);
  const displayTitle = localize(product.title, product.titleEn);
  const displayVendor = localize(product.vendor.storeName, product.vendor.storeNameEn);
  const displayCategory = localize(product.category.name, product.category.nameEn);

  return (
    <article className="group bg-white rounded-xl border border-[#E6E0D6] overflow-hidden flex flex-col hover:border-[#141414]/40 hover:shadow-md transition-all duration-200">
      {/* Compact Visual Container */}
      <div className="relative aspect-square bg-[#F2EEE8] overflow-hidden">
        <Link
          href={`/product/${encodeRouteSlug(product.slug)}`}
          onClick={trackProductClick}
          className="block w-full h-full"
        >
          <img
            src={displayImage}
            alt={displayTitle}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : undefined}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </Link>

        {/* Top badges */}
        <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1.5 pointer-events-none">
          <Link
            href={`/brand/${encodeRouteSlug(product.vendor.slug)}`}
            className="pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 text-[10px] font-bold text-[#141414] border border-stone-200/80 hover:bg-[#141414] hover:text-white transition truncate max-w-[75%]"
          >
            <span className="truncate">{displayVendor}</span>
            {product.vendor.isVerified && (
              <BadgeCheck className="w-3 h-3 text-[#A45A45] shrink-0" aria-hidden="true" />
            )}
          </Link>

          <button
            suppressHydrationWarning
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={
              isWishlisted
                ? isEn
                  ? "Remove from wishlist"
                  : "إزالة من المفضلة"
                : isEn
                ? "Add to wishlist"
                : "إضافة للمفضلة"
            }
            className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 border border-stone-200/80 flex items-center justify-center hover:scale-105 transition cursor-pointer shrink-0"
          >
            <Heart
              aria-hidden="true"
              className={`w-3.5 h-3.5 transition ${
                isWishlisted
                  ? "fill-[#A45A45] text-[#A45A45]"
                  : "text-[#141414]"
              }`}
            />
          </button>
        </div>

        {product.totalStock === 0 && (
          <div className="absolute bottom-2 start-2 px-2 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold">
            {isEn ? "Out of Stock" : "نفدت الكمية"}
          </div>
        )}
      </div>

      {/* Compact Info Body */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px] text-stone-500">
            <span className="truncate">{displayCategory}</span>
            {product.reviewCount > 0 && (
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#141414] shrink-0">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                {product.averageRating.toFixed(1)}
              </span>
            )}
          </div>

          <Link
            href={`/product/${encodeRouteSlug(product.slug)}`}
            onClick={trackProductClick}
            className="block font-bold text-xs sm:text-sm leading-snug text-[#141414] hover:text-[#A45A45] transition line-clamp-2"
          >
            {displayTitle}
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-100">
          <span className="text-[10px] font-semibold text-stone-500 truncate">
            {product.availableSizes.length > 0
              ? `${isEn ? "Sizes:" : "المقاسات:"} ${product.availableSizes.join(
                  " · "
                )}`
              : isEn
              ? "Unavailable"
              : "غير متوفر"}
          </span>
          <span className="font-extrabold text-xs sm:text-sm text-[#141414] shrink-0">
            {formatEGP(product.basePrice, locale)}
          </span>
        </div>
      </div>
    </article>
  );
}
