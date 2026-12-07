import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { queryPublicOutfits } from "@/lib/outfits";
import { buildHomeFeedPage, HOME_SLOTS_PER_PAGE } from "@/lib/home-feed";
import { resolveServerGenderPreference } from "@/lib/gender-server";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { ProductCard } from "@/components/ProductCard";
import { OutfitCard } from "@/components/OutfitCard";
import { HomePaginationControls } from "@/components/HomePaginationControls";
import { HomeGenderPills } from "@/components/HomeGenderPills";

async function HomeProductsSection({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [sp, locale] = await Promise.all([searchParams, getServerLocale()]);
  const isEn = locale === "en";

  const { gender } = await resolveServerGenderPreference(sp, {
    allowCategoryFallback: true,
  });

  const rawPage = typeof sp.page === "string" ? Number(sp.page) : 1;
  const requestedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const [allProducts, allOutfits, categories] = await Promise.all([
    queryCatalogProducts({
      gender,
      sort: "newest",
    }),
    queryPublicOutfits({
      gender,
      includeUnavailable: false,
    }),
    prisma.category.findMany({
      where: { parentId: null },
      select: { id: true, name: true, nameEn: true, slug: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const { items: feedItems, totalItems, page, totalPages } = buildHomeFeedPage({
    allProducts,
    allOutfits,
    requestedPage,
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Compact Gender Switcher + Quick Outfits Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E0D6]">
        <div className="flex flex-wrap items-center gap-2">
          <HomeGenderPills activeGender={gender} />
          <Link
            href="/outfits"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] border border-[#A45A45]/25 hover:bg-[#A45A45] hover:text-white text-xs sm:text-sm font-extrabold transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{translate(locale, "navOutfits")}</span>
          </Link>
        </div>

        <p className="text-xs font-bold text-stone-500">
          {isEn
            ? `${totalItems} items · Page ${page} of ${totalPages}`
            : `${totalItems} عنصر · صفحة ${page} من ${totalPages}`}
        </p>
      </div>

      {categories.length > 0 && (
        <div
          aria-label={isEn ? "Shop by category" : "تسوق حسب القسم"}
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <Link
            href={gender === "ALL" ? "/shop" : `/shop?gender=${gender}`}
            className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition"
          >
            {isEn ? "All Categories" : "كل الأقسام"}
          </Link>
          {categories.map((cat) => {
            const label = isEn ? cat.nameEn?.trim() || cat.name : cat.name;
            const href =
              gender === "ALL"
                ? `/shop?category=${encodeURIComponent(cat.slug)}`
                : `/shop?category=${encodeURIComponent(cat.slug)}&gender=${gender}`;
            return (
              <Link
                key={cat.id}
                href={href}
                className="shrink-0 px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#A45A45] hover:text-[#A45A45] text-xs font-bold transition whitespace-nowrap"
              >
                {label}
              </Link>
            );
          })}
        </div>
      )}

      {/* Unified 12-Card Interleaved Products + Outfits Grid */}
      {feedItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center space-y-3">
          <p className="text-sm font-extrabold text-[#141414]">
            {isEn
              ? "No products available in this category yet"
              : "لا توجد منتجات متاحة في هذا القسم حالياً"}
          </p>
          <Link
            href="/?gender=ALL"
            className="inline-block px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold"
          >
            {isEn ? "View All Products" : "عرض كل المنتجات"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-4">
          {feedItems.map((entry, idx) =>
            entry.kind === "outfit" ? (
              <OutfitCard
                key={`outfit-${entry.item.id}`}
                outfit={entry.item}
                priority={idx < 3}
              />
            ) : (
              <ProductCard
                key={`product-${entry.item.id}`}
                product={entry.item}
                priority={idx < 3}
              />
            )
          )}
        </div>
      )}

      {/* Clear Bottom Pagination & Next-Page Notice */}
      <HomePaginationControls
        page={page}
        totalPages={totalPages}
        activeGender={gender}
      />
    </div>
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="h-10 w-64 rounded-xl bg-stone-200 animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {Array.from({ length: HOME_SLOTS_PER_PAGE }).map((_, i) => (
              <div
                key={i}
                className="aspect-square rounded-xl bg-stone-200 animate-pulse"
              />
            ))}
          </div>
        </div>
      }
    >
      <HomeProductsSection searchParams={searchParams} />
    </Suspense>
  );
}
