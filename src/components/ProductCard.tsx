"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Heart, Star } from "lucide-react";
import type { ProductCardDTO } from "@/lib/catalog";
import { formatEGP } from "@/lib/constants";
import { useAuthCart } from "@/components/AuthCartProvider";

export function ProductCard({ product }: { product: ProductCardDTO }) {
  const { wishlistIds, toggleWishlist } = useAuthCart();
  const [selectedColorHex, setSelectedColorHex] = useState(
    product.colors[0]?.colorHex ?? ""
  );

  const activeColor =
    product.colors.find((c) => c.colorHex === selectedColorHex) ??
    product.colors[0];

  const displayImage =
    activeColor?.imageUrl ??
    product.images[0]?.imageUrl ??
    "/api/garment-svg?type=tee&color=%2318181B";

  const isWishlisted = wishlistIds.includes(product.id);

  return (
    <article className="group bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden flex flex-col hover:border-[#141414]/40 hover:shadow-[0_14px_35px_-18px_rgba(20,20,20,0.22)] transition-all duration-300">
      {/* Visual Container */}
      <div className="relative aspect-[4/5] bg-[#F2EEE8] overflow-hidden">
        <Link href={`/product/${product.slug}`} className="block w-full h-full">
          <img
            src={displayImage}
            alt={product.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
          />
        </Link>

        {/* Top badges */}
        <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2 pointer-events-none">
          <Link
            href={`/brand/${product.vendor.slug}`}
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur text-[11px] font-bold text-[#141414] border border-stone-200/80 hover:bg-[#141414] hover:text-white transition"
          >
            <span>{product.vendor.storeName}</span>
            {product.vendor.isVerified && (
              <BadgeCheck className="w-3.5 h-3.5 text-[#A45A45]" />
            )}
          </Link>

          <button suppressHydrationWarning
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={isWishlisted ? "إزالة من المفضلة" : "إضافة للمفضلة"}
            className="pointer-events-auto w-8 h-8 rounded-full bg-white/90 backdrop-blur border border-stone-200/80 flex items-center justify-center hover:scale-105 transition cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 transition ${
                isWishlisted
                  ? "fill-[#A45A45] text-[#A45A45]"
                  : "text-[#141414]"
              }`}
            />
          </button>
        </div>

        {product.totalStock === 0 && (
          <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/80 text-white text-[11px] font-bold">
            نفدت الكمية
          </div>
        )}
      </div>

      {/* Info Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
            <span>{product.category.name}</span>
            {product.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#141414]">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {product.averageRating.toFixed(1)}
              </span>
            )}
          </div>

          <Link
            href={`/product/${product.slug}`}
            className="block font-bold text-sm sm:text-[15px] leading-snug text-[#141414] hover:text-[#A45A45] transition line-clamp-2"
          >
            {product.title}
          </Link>
        </div>

        {/* Color Swatches + Price */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
          <div className="flex items-center gap-1.5">
            {product.colors.map((c) => (
              <button suppressHydrationWarning
                key={c.colorHex}
                type="button"
                title={c.colorName}
                onClick={() => setSelectedColorHex(c.colorHex)}
                className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                  selectedColorHex === c.colorHex
                    ? "ring-2 ring-[#141414] ring-offset-1 border-white"
                    : "border-stone-300"
                }`}
                style={{ backgroundColor: c.colorHex }}
                aria-label={`لون ${c.colorName}`}
              />
            ))}
          </div>

          <span className="font-extrabold text-sm sm:text-base text-[#141414]">
            {formatEGP(product.basePrice)}
          </span>
        </div>
      </div>
    </article>
  );
}
