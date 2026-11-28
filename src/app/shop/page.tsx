import React, { Suspense } from "react";
import type { ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { queryCatalogProducts } from "@/lib/catalog";
import { PRODUCT_SIZES } from "@/lib/constants";
import { ShopCatalogClient } from "@/components/ShopCatalogClient";

async function ShopLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const str = (key: string) => {
    const val = sp[key];
    return typeof val === "string" ? val : undefined;
  };

  const q = str("q");
  const categoriesParam = str("category")?.split(",").filter(Boolean);
  const brandsParam = str("brand")?.split(",").filter(Boolean);
  const sizesParam = str("size")
    ?.split(",")
    .map((s) => s.toUpperCase())
    .filter((s) => PRODUCT_SIZES.includes(s as ProductSize)) as
    | ProductSize[]
    | undefined;
  const colorsParam = str("color")?.split(",").filter(Boolean);
  const minPrice = str("minPrice") ? Number(str("minPrice")) : undefined;
  const maxPrice = str("maxPrice") ? Number(str("maxPrice")) : undefined;
  const sortRaw = str("sort");
  const sort =
    sortRaw === "price_asc" || sortRaw === "price_desc" || sortRaw === "rating"
      ? sortRaw
      : "newest";

  const [initialProducts, categories, brands, allVariants] = await Promise.all([
    queryCatalogProducts({
      q,
      categories: categoriesParam,
      brands: brandsParam,
      sizes: sizesParam,
      colors: colorsParam,
      minPrice: minPrice !== undefined && !Number.isNaN(minPrice) ? minPrice : undefined,
      maxPrice: maxPrice !== undefined && !Number.isNaN(maxPrice) ? maxPrice : undefined,
      sort,
    }),
    prisma.category.findMany({
      where: { parentId: null },
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
    }),
    prisma.vendor.findMany({
      where: { status: "APPROVED" },
      select: { id: true, storeName: true, slug: true },
      orderBy: { storeName: "asc" },
    }),
    prisma.productVariant.findMany({
      select: { colorName: true, colorHex: true },
      distinct: ["colorHex"],
    }),
  ]);

  return (
    <ShopCatalogClient
      initialProducts={initialProducts}
      categories={categories}
      brands={brands}
      availableColors={allVariants}
    />
  );
}

export default function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="h-12 w-64 rounded-xl bg-stone-200 animate-pulse mb-8" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-3 h-96 rounded-2xl bg-stone-200 animate-pulse" />
            <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-96 rounded-2xl bg-stone-200 animate-pulse"
                />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <ShopLoader searchParams={searchParams} />
    </Suspense>
  );
}
