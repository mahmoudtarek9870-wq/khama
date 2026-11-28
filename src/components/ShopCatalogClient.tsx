"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  SlidersHorizontal,
  Search,
  X,
  RotateCcw,
} from "lucide-react";
import type { ProductCardDTO } from "@/lib/catalog";
import { PRODUCT_SIZES } from "@/lib/constants";
import { ProductCard } from "@/components/ProductCard";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface BrandOption {
  id: string;
  storeName: string;
  slug: string;
}

interface ColorOption {
  colorName: string;
  colorHex: string;
}

interface ShopCatalogClientProps {
  initialProducts: ProductCardDTO[];
  categories: CategoryOption[];
  brands: BrandOption[];
  availableColors: ColorOption[];
}

interface FilterState {
  q: string;
  categories: string[];
  brands: string[];
  sizes: string[];
  colors: string[];
  minPrice: string;
  maxPrice: string;
  sort: string;
}

function parseFiltersFromParams(sp: URLSearchParams): FilterState {
  return {
    q: sp.get("q") || "",
    categories: sp.get("category")?.split(",").filter(Boolean) || [],
    brands: sp.get("brand")?.split(",").filter(Boolean) || [],
    sizes: sp.get("size")?.split(",").filter(Boolean) || [],
    colors: sp.get("color")?.split(",").filter(Boolean) || [],
    minPrice: sp.get("minPrice") || "",
    maxPrice: sp.get("maxPrice") || "",
    sort: sp.get("sort") || "newest",
  };
}

function buildCanonicalQs(f: FilterState): string {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.categories.length) params.set("category", f.categories.join(","));
  if (f.brands.length) params.set("brand", f.brands.join(","));
  if (f.sizes.length) params.set("size", f.sizes.join(","));
  if (f.colors.length) params.set("color", f.colors.join(","));
  if (f.minPrice.trim()) params.set("minPrice", f.minPrice.trim());
  if (f.maxPrice.trim()) params.set("maxPrice", f.maxPrice.trim());
  if (f.sort && f.sort !== "newest") params.set("sort", f.sort);
  return params.toString();
}

export function ShopCatalogClient({
  initialProducts,
  categories,
  brands,
  availableColors,
}: ShopCatalogClientProps) {
  const searchParams = useSearchParams();
  const urlSearchString = searchParams.toString();

  const [products, setProducts] = useState<ProductCardDTO[]>(initialProducts);
  const [loading, setLoading] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const initialFilters = useMemo(
    () => parseFiltersFromParams(new URLSearchParams(urlSearchString)),
    // Run only once on mount; external changes are handled below via urlSearchString
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [q, setQ] = useState(initialFilters.q);
  const [selectedCats, setSelectedCats] = useState<string[]>(
    initialFilters.categories
  );
  const [selectedBrands, setSelectedBrands] = useState<string[]>(
    initialFilters.brands
  );
  const [selectedSizes, setSelectedSizes] = useState<string[]>(
    initialFilters.sizes
  );
  const [selectedColors, setSelectedColors] = useState<string[]>(
    initialFilters.colors
  );
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [sort, setSort] = useState(initialFilters.sort);

  const initialQs = useMemo(
    () => buildCanonicalQs(initialFilters),
    [initialFilters]
  );

  // Track last query synced to URL and last query fetched from API to prevent loops
  const lastSyncedQsRef = useRef<string>(initialQs);
  const lastFetchedQsRef = useRef<string>(initialQs);

  // Sync only when URL changes externally (e.g. clicking a category link in Navbar or browser Back/Forward)
  useEffect(() => {
    const parsed = parseFiltersFromParams(new URLSearchParams(urlSearchString));
    const incomingQs = buildCanonicalQs(parsed);
    if (incomingQs === lastSyncedQsRef.current) {
      return;
    }

    lastSyncedQsRef.current = incomingQs;
    Promise.resolve().then(() => {
      setQ(parsed.q);
      setSelectedCats(parsed.categories);
      setSelectedBrands(parsed.brands);
      setSelectedSizes(parsed.sizes);
      setSelectedColors(parsed.colors);
      setMinPrice(parsed.minPrice);
      setMaxPrice(parsed.maxPrice);
      setSort(parsed.sort);
    });
  }, [urlSearchString]);

  // Canonical query string derived from current filter UI state
  const currentQs = useMemo(
    () =>
      buildCanonicalQs({
        q,
        categories: selectedCats,
        brands: selectedBrands,
        sizes: selectedSizes,
        colors: selectedColors,
        minPrice,
        maxPrice,
        sort,
      }),
    [
      q,
      selectedCats,
      selectedBrands,
      selectedSizes,
      selectedColors,
      minPrice,
      maxPrice,
      sort,
    ]
  );

  // Fetch filtered products once whenever canonical filter query actually changes
  useEffect(() => {
    if (currentQs === lastFetchedQsRef.current) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      lastSyncedQsRef.current = currentQs;
      lastFetchedQsRef.current = currentQs;

      const targetUrl = currentQs ? `/shop?${currentQs}` : "/shop";
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", targetUrl);
      }

      setLoading(true);
      try {
        const res = await fetch(
          `/api/products${currentQs ? `?${currentQs}` : ""}`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        if (res.ok) {
          const data = await res.json();
          setProducts(data.products || []);
        }
      } catch {
        // aborted or failed
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [currentQs]);

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setter(
      list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
    );
  };

  const clearAllFilters = () => {
    setQ("");
    setSelectedCats([]);
    setSelectedBrands([]);
    setSelectedSizes([]);
    setSelectedColors([]);
    setMinPrice("");
    setMaxPrice("");
    setSort("newest");
  };

  const activeFiltersCount =
    selectedCats.length +
    selectedBrands.length +
    selectedSizes.length +
    selectedColors.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (q.trim() ? 1 : 0);

  const filterSidebarContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
        <h3 className="font-extrabold text-sm">تصفية النتائج</h3>
        {activeFiltersCount > 0 && (
          <button
            suppressHydrationWarning
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>مسح الكل ({activeFiltersCount})</span>
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-extrabold text-stone-500">الأقسام</h4>
        <div className="space-y-2">
          {categories.map((cat) => (
            <label
              key={cat.id}
              className="flex items-center gap-2.5 text-sm cursor-pointer select-none"
            >
              <input
                suppressHydrationWarning
                type="checkbox"
                checked={selectedCats.includes(cat.slug)}
                onChange={() =>
                  toggleItem(selectedCats, setSelectedCats, cat.slug)
                }
                className="w-4 h-4 accent-[#141414] rounded cursor-pointer"
              />
              <span className="font-medium text-stone-800">{cat.name}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Brand Filter */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">البراندات</h4>
        <div className="space-y-2">
          {brands.map((brand) => (
            <label
              key={brand.id}
              className="flex items-center gap-2.5 text-sm cursor-pointer select-none"
            >
              <input
                suppressHydrationWarning
                type="checkbox"
                checked={selectedBrands.includes(brand.slug)}
                onChange={() =>
                  toggleItem(selectedBrands, setSelectedBrands, brand.slug)
                }
                className="w-4 h-4 accent-[#141414] rounded cursor-pointer"
              />
              <span className="font-medium text-stone-800">
                {brand.storeName}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Size Filter */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">المقاسات المتاحة</h4>
        <div className="flex flex-wrap gap-2">
          {PRODUCT_SIZES.map((size) => {
            const active = selectedSizes.includes(size);
            return (
              <button
                suppressHydrationWarning
                key={size}
                type="button"
                onClick={() => toggleItem(selectedSizes, setSelectedSizes, size)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-[#141414] text-white border-[#141414]"
                    : "bg-white text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Swatches */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">الألوان</h4>
        <div className="flex flex-wrap gap-2">
          {availableColors.map((color) => {
            const active = selectedColors.includes(color.colorHex);
            return (
              <button
                suppressHydrationWarning
                key={color.colorHex}
                type="button"
                title={color.colorName}
                onClick={() =>
                  toggleItem(selectedColors, setSelectedColors, color.colorHex)
                }
                className={`w-7 h-7 rounded-full border transition cursor-pointer ${
                  active
                    ? "ring-2 ring-[#141414] ring-offset-2 border-white"
                    : "border-stone-300 hover:scale-110"
                }`}
                style={{ backgroundColor: color.colorHex }}
                aria-label={color.colorName}
              />
            );
          })}
        </div>
      </div>

      {/* Price Range */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">
          نطاق السعر (ج.م)
        </h4>
        <div className="grid grid-cols-2 gap-2">
          <input
            suppressHydrationWarning
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="من"
            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
          />
          <input
            suppressHydrationWarning
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="إلى"
            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Header & Search + Sort Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E6E0D6]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
            كتالوج خامة
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            عرض {products.length} قطعة من أحدث إصدارات البراندات المصرية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              suppressHydrationWarning
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث بالاسم أو الخامة أو البراند..."
              className="w-full rounded-full border border-[#E6E0D6] bg-white pr-10 pl-4 py-2.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <select
            suppressHydrationWarning
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-full border border-[#E6E0D6] bg-white px-4 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#141414] cursor-pointer"
          >
            <option value="newest">الترتيب: الأحدث</option>
            <option value="price_asc">الأقل سعراً</option>
            <option value="price_desc">الأعلى سعراً</option>
            <option value="rating">الأعلى تقييماً</option>
          </select>

          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 rounded-full border border-[#141414] bg-[#141414] text-white px-4 py-2.5 text-sm font-bold"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>فلاتر {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ""}</span>
          </button>
        </div>
      </div>

      {/* Layout: Sidebar + Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 sticky top-28">
            {filterSidebarContent}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden bg-black/50 flex justify-end">
            <div className="bg-[#FAF8F5] w-full max-w-xs h-full overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-base">تصفية الكتالوج</span>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="p-2 rounded-lg bg-white border border-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {filterSidebarContent}
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full py-3 rounded-full bg-[#141414] text-white font-bold text-sm"
              >
                عرض النتائج ({products.length})
              </button>
            </div>
          </div>
        )}

        {/* Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 opacity-70 transition-opacity">
              {products.length > 0
                ? products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))
                : Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-96 rounded-2xl bg-stone-200 animate-pulse"
                    />
                  ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
              <p className="text-lg font-extrabold text-[#141414]">
                لا توجد منتجات مطابقة للفلاتر المختارة
              </p>
              <p className="text-sm text-stone-500">
                جرّب تعديل كلمة البحث أو إزالة بعض قيود المقاس أو السعر.
              </p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة ضبط الفلاتر</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
