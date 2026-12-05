import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { queryCatalogPage } from "@/lib/catalog";
import { queryPublicOutfits } from "@/lib/outfits";
import { resolveServerGenderPreference } from "@/lib/gender-server";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { ProductCard } from "@/components/ProductCard";
import { OutfitCard } from "@/components/OutfitCard";
import { HomePaginationControls } from "@/components/HomePaginationControls";
import { HomeGenderPills } from "@/components/HomeGenderPills";

const PAGE_SIZE = 6;

async function HomeProductsSection({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [sp, locale] = await Promise.all([searchParams, getServerLocale()]);
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const { gender } = await resolveServerGenderPreference(sp, {
    allowCategoryFallback: true,
  });

  const rawPage = typeof sp.page === "string" ? Number(sp.page) : 1;
  const requestedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const showShopTheLook = gender === "ALL" && requestedPage === 1;

  const [{ products, totalCount, page, totalPages }, featuredOutfits] =
    await Promise.all([
      queryCatalogPage(
        {
          gender,
          sort: "newest",
        },
        requestedPage,
        PAGE_SIZE
      ),
      showShopTheLook
        ? queryPublicOutfits({ limit: 3, includeUnavailable: false, gender })
        : Promise.resolve([]),
    ]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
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
            ? `${totalCount} items · Page ${page} of ${totalPages}`
            : `${totalCount} منتج · صفحة ${page} من ${totalPages}`}
        </p>
      </div>

      {/* Curated Outfit Bundles Showcase (Shop the Look) */}
      {showShopTheLook && featuredOutfits.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#A45A45]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{translate(locale, "outfitBadgeLabel")}</span>
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#141414]">
                {translate(locale, "shopTheLookHeading")}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {translate(locale, "shopTheLookSub")}
              </p>
            </div>
            <Link
              href="/outfits"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E6E0D6] hover:border-[#141414] text-xs font-extrabold text-[#141414] transition shrink-0"
            >
              <span>{translate(locale, "viewAllOutfits")}</span>
              <ForwardArrow className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
            {featuredOutfits.map((outfit) => (
              <OutfitCard key={outfit.id} outfit={outfit} />
            ))}
          </div>
        </section>
      )}

      {/* Compact Products Grid */}
      {products.length === 0 ? (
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
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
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
            {Array.from({ length: 6 }).map((_, i) => (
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
