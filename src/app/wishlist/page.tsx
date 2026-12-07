"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ArrowLeft, ArrowRight } from "lucide-react";
import type { ProductCardDTO } from "@/lib/catalog";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { ProductCard } from "@/components/ProductCard";

export default function WishlistPage() {
  const { user, authLoading, wishlistIds } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";
  const [items, setItems] = useState<ProductCardDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (authLoading) return;
      if (!user) {
        setItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/api/wishlist", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setItems(data.items || []);
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [authLoading, user, wishlistIds.length]);

  const visibleItems = items.filter((item) => wishlistIds.includes(item.id));
  const BrowseArrow = isEn ? ArrowRight : ArrowLeft;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {isEn ? "My Wishlist" : "قائمة المفضلة"}
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            {isEn
              ? "Saved pieces from Egyptian brands to revisit anytime"
              : "القطع المحفوظة من المتاجر المصرية للرجوع إليها في أي وقت"}
          </p>
        </div>
        <Link
          href="/shop"
          className="text-sm font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1"
        >
          <span>{isEn ? "Browse more" : "تصفح المزيد"}</span>
          <BrowseArrow className="w-4 h-4" />
        </Link>
      </div>

      {authLoading || loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-96 rounded-2xl bg-stone-200 animate-pulse" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
          <Heart className="w-10 h-10 text-stone-300 mx-auto" />
          <h2 className="text-xl font-extrabold">
            {isEn ? "Your wishlist is empty" : "المفضلة فارغة حالياً"}
          </h2>
          <p className="text-sm text-stone-500">
            {isEn
              ? "Tap the heart icon on any piece to save it here."
              : "اضغط على أيقونة القلب على أي قطعة لحفظها هنا."}
          </p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold"
          >
            {isEn ? "Explore Catalog" : "استكشف الكتالوج"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {visibleItems.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
