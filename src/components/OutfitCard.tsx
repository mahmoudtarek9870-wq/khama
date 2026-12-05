"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, Layers, Sparkles } from "lucide-react";
import type { OutfitDTO } from "@/lib/outfits";
import { formatEGP } from "@/lib/constants";
import { useLocale } from "@/components/I18nProvider";

export function OutfitCard({ outfit }: { outfit: OutfitDTO }) {
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const displayTitle = localize(outfit.title, outfit.titleEn);
  const displayDesc = localize(
    outfit.description ?? "",
    outfit.descriptionEn
  );
  const displayVendor = localize(
    outfit.vendor.storeName,
    outfit.vendor.storeNameEn
  );

  const pieceThumbnails = outfit.items
    .slice(0, 4)
    .map((item) => item.product.images[0]?.imageUrl)
    .filter((url): url is string => Boolean(url));

  return (
    <article className="group bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden flex flex-col hover:border-[#141414]/50 hover:shadow-lg transition-all duration-200">
      {/* Tall Lookbook Visual */}
      <div className="relative aspect-[4/5] bg-[#F2EEE8] overflow-hidden">
        <Link href={`/outfits/${outfit.slug}`} className="block w-full h-full">
          <img
            src={outfit.imageUrl}
            alt={displayTitle}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </Link>

        {/* Top Badges */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <Link
            href={`/brand/${outfit.vendor.slug}`}
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-[11px] font-bold text-[#141414] border border-stone-200/80 hover:bg-[#141414] hover:text-white transition truncate max-w-[65%]"
          >
            <span className="truncate">{displayVendor}</span>
            {outfit.vendor.isVerified && (
              <BadgeCheck className="w-3.5 h-3.5 text-[#A45A45] shrink-0" />
            )}
          </Link>

          {outfit.savingsPercent > 0 && outfit.isAvailable && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#A45A45] text-white text-[11px] font-extrabold shadow-sm shrink-0">
              <Sparkles className="w-3 h-3" />
              {t("outfitSavePct", { pct: outfit.savingsPercent })}
            </span>
          )}
        </div>

        {/* Piece Thumbnails Strip at Bottom */}
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-sm text-white px-2.5 py-1 rounded-full text-[11px] font-bold">
            <Layers className="w-3.5 h-3.5 text-[#D99B52]" />
            <span>
              {t("outfitPiecesCount", { count: outfit.activePiecesCount })}
            </span>
          </div>

          {pieceThumbnails.length > 0 && (
            <div className="flex items-center -space-x-1.5 rtl:space-x-reverse">
              {pieceThumbnails.map((thumbUrl, idx) => (
                <div
                  key={`${outfit.id}-thumb-${idx}`}
                  className="w-8 h-8 rounded-lg overflow-hidden border-2 border-white bg-[#F2EEE8] shadow-sm"
                >
                  <img
                    src={thumbUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {!outfit.isAvailable && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center p-4 pointer-events-none">
            <span className="px-3.5 py-1.5 rounded-full bg-black/85 text-white text-xs font-extrabold border border-white/20">
              {t("outfitUnavailableBadge")}
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#A45A45]">
            {t("outfitBadgeLabel")}
          </span>
          <Link
            href={`/outfits/${outfit.slug}`}
            className="block font-extrabold text-base text-[#141414] hover:text-[#A45A45] transition line-clamp-1"
          >
            {displayTitle}
          </Link>
          {displayDesc && (
            <p className="text-xs text-stone-500 line-clamp-1">{displayDesc}</p>
          )}
        </div>

        <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-base font-extrabold text-[#141414]">
              {formatEGP(outfit.bundlePrice, locale)}
            </span>
            {outfit.savingsAmount > 0 && (
              <>
                <span className="text-xs text-stone-400 line-through">
                  {formatEGP(outfit.individualTotal, locale)}
                </span>
                <span className="text-[11px] font-bold text-emerald-700">
                  {t("outfitSaveAmount", {
                    amount: formatEGP(outfit.savingsAmount, locale),
                  })}
                </span>
              </>
            )}
          </div>

          <Link
            href={`/outfits/${outfit.slug}`}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#141414] hover:text-[#A45A45] transition shrink-0"
          >
            <span>{isEn ? "Shop Look" : "تسوّق الطقم"}</span>
            <ForwardArrow className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
