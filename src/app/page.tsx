import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { queryCatalogPage } from "@/lib/catalog";
import { getServerLocale } from "@/lib/i18n/server";
import { ProductCard } from "@/components/ProductCard";
import { HomePaginationControls } from "@/components/HomePaginationControls";

const PAGE_SIZE = 6;

async function HomeProductsSection({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [sp, locale] = await Promise.all([searchParams, getServerLocale()]);
  const isEn = locale === "en";
  const rawCategory =
    typeof sp.category === "string" ? sp.category.trim() : undefined;
  const activeCategory =
    rawCategory === "men" || rawCategory === "women" ? rawCategory : undefined;

  const rawPage = typeof sp.page === "string" ? Number(sp.page) : 1;
  const requestedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const { products, totalCount, page, totalPages } = await queryCatalogPage(
    {
      categories: activeCategory ? [activeCategory] : undefined,
      sort: "newest",
    },
    requestedPage,
    PAGE_SIZE
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Compact Men / Women Category Switcher Only */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E0D6]">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold transition ${
              !activeCategory
                ? "bg-[#141414] text-white"
                : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
            }`}
          >
            {isEn ? "All Products" : "كل المنتجات"}
          </Link>
          <Link
            href="/?category=men"
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold transition ${
              activeCategory === "men"
                ? "bg-[#141414] text-white"
                : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
            }`}
          >
            {isEn ? "Men" : "رجالي"}
          </Link>
          <Link
            href="/?category=women"
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold transition ${
              activeCategory === "women"
                ? "bg-[#141414] text-white"
                : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
            }`}
          >
            {isEn ? "Women" : "حريمي"}
          </Link>
        </div>

        <p className="text-xs font-bold text-stone-500">
          {isEn
            ? `${totalCount} items · Page ${page} of ${totalPages}`
            : `${totalCount} منتج · صفحة ${page} من ${totalPages}`}
        </p>
      </div>

      {/* Compact Products Grid */}
      {products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center space-y-3">
          <p className="text-sm font-extrabold text-[#141414]">
            {isEn
              ? "No products available in this category yet"
              : "لا توجد منتجات متاحة في هذا القسم حالياً"}
          </p>
          <Link
            href="/"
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
        activeCategory={activeCategory}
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
