"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, Layers } from "lucide-react";
import type { OutfitDTO } from "@/lib/outfits";
import { formatEGP } from "@/lib/constants";
import { encodeRouteSlug } from "@/lib/slugs";
import { useLocale } from "@/components/I18nProvider";

export function OutfitCard({
  outfit,
  priority = false,
}: {
  outfit: OutfitDTO;
  priority?: boolean;
}) {
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const displayTitle = localize(outfit.title, outfit.titleEn);
  const displayVendor = localize(
    outfit.vendor.storeName,
    outfit.vendor.storeNameEn
  );

  const pieceThumbnails = outfit.items
    .slice(0, 4)
    .map((item) => item.product.images[0]?.imageUrl)
    .filter((url): url is string => Boolean(url));

  return (
    <article className="group bg-white rounded-xl border border-[#A45A45]/45 ring-1 ring-[#A45A45]/15 overflow-hidden flex flex-col hover:border-[#A45A45] hover:shadow-md transition-all duration-200">
      {/* Unified Square Proportion matching ProductCard */}
      <div className="relative aspect-square bg-[#F2EEE8] overflow-hidden">
        <Link href={`/outfits/${encodeRouteSlug(outfit.slug)}`} className="block w-full h-full">
          <img
            src={outfit.imageUrl}
            alt={displayTitle}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : undefined}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </Link>

        {/* Non-overlapping Flex-Wrap Top Badges */}
        <div className="absolute top-2 inset-x-2 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#141414]/90 text-white text-[10px] font-extrabold shadow-sm max-w-full">
            <Layers className="w-3 h-3 text-[#D99B52] shrink-0" />
            <span className="truncate">
              {isEn
                ? `Full Outfit • ${outfit.activePiecesCount} pcs`
                : `طقم كامل • ${outfit.activePiecesCount} قطع`}
            </span>
          </span>

          {outfit.savingsPercent > 0 && outfit.isAvailable && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#A45A45] text-white text-[10px] font-extrabold shadow-sm shrink-0">
              {isEn
                ? `Save ${outfit.savingsPercent}%`
                : `وفّر ${outfit.savingsPercent}%`}
            </span>
          )}
        </div>

        {/* Mini Piece Thumbnails Strip at Bottom */}
        {pieceThumbnails.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute bottom-2 inset-x-2 flex items-center justify-end pointer-events-none"
          >
            <div className="flex items-center -space-x-1.5 rtl:space-x-reverse">
              {pieceThumbnails.map((thumbUrl, idx) => (
                <div
                  key={`${outfit.id}-thumb-${idx}`}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-md overflow-hidden border border-white bg-[#F2EEE8] shadow-sm"
                >
                  <img
                    src={thumbUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {!outfit.isAvailable && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center p-3 pointer-events-none">
            <span className="px-3 py-1 rounded-full bg-black/85 text-white text-[11px] font-extrabold border border-white/20">
              {t("outfitUnavailableBadge")}
            </span>
          </div>
        )}
      </div>

      {/* Compact Info Body aligned with ProductCard */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px] text-stone-500">
            <Link
              href={`/brand/${encodeRouteSlug(outfit.vendor.slug)}`}
              className="inline-flex items-center gap-1 font-semibold hover:text-[#A45A45] transition truncate min-w-0"
            >
              <span className="truncate">{displayVendor}</span>
              {outfit.vendor.isVerified && (
                <BadgeCheck className="w-3 h-3 text-[#A45A45] shrink-0" />
              )}
            </Link>
            <span className="font-extrabold text-[#A45A45] shrink-0">
              {isEn ? "Bundle" : "باقة"}
            </span>
          </div>

          <Link
            href={`/outfits/${encodeRouteSlug(outfit.slug)}`}
            className="block font-bold text-xs sm:text-sm leading-snug text-[#141414] hover:text-[#A45A45] transition line-clamp-2"
          >
            {displayTitle}
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-100">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="font-extrabold text-xs sm:text-sm text-[#141414] shrink-0">
              {formatEGP(outfit.bundlePrice, locale)}
            </span>
            {outfit.savingsAmount > 0 && (
              <span className="text-[10px] text-stone-400 line-through truncate">
                {formatEGP(outfit.individualTotal, locale)}
              </span>
            )}
          </div>

          <Link
            href={`/outfits/${encodeRouteSlug(outfit.slug)}`}
            className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#A45A45] hover:text-[#141414] transition shrink-0"
          >
            <span>{isEn ? "Shop Look" : "تسوّق"}</span>
            <ForwardArrow className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </article>
  );
}
