"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Search,
  X,
  RotateCcw,
} from "lucide-react";
import type { ProductSize } from "@prisma/client";
import type { ProductCardDTO } from "@/lib/catalog";
import { PRODUCT_SIZES } from "@/lib/constants";
import {
  GENDER_PREFERENCES,
  getGenderPreferenceLabel,
  normalizeGenderPreference,
  type GenderPreference,
} from "@/lib/gender";
import { useAuthCart } from "@/components/AuthCartProvider";
import { ProductCard } from "@/components/ProductCard";
import { useLocale } from "@/components/I18nProvider";
import { VisitorAffinityTracker } from "@/lib/ranking/VisitorAffinityTracker";

interface CategoryOption {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
}

interface ShopCatalogClientProps {
  initialProducts: ProductCardDTO[];
  categories: CategoryOption[];
  initialGender?: GenderPreference;
  hasExplicitUrlGender?: boolean;
}

interface FilterState {
  q: string;
  gender: GenderPreference;
  categories: string[];
  brands: string[];
  sizes: string[];
  minPrice: string;
  maxPrice: string;
  sort: string;
}

const SHOP_PAGE_SIZE = 6;

function parseFiltersFromParams(
  sp: URLSearchParams,
  defaultGender: GenderPreference
): FilterState {
  const rawGender = sp.get("gender");
  const gender = rawGender
    ? normalizeGenderPreference(rawGender, defaultGender)
    : defaultGender;
  return {
    q: sp.get("q") || "",
    gender,
    categories: sp.get("category")?.split(",").filter(Boolean) || [],
    brands: sp.get("brand")?.split(",").filter(Boolean) || [],
    sizes: sp.get("size")?.split(",").filter(Boolean) || [],
    minPrice: sp.get("minPrice") || "",
    maxPrice: sp.get("maxPrice") || "",
    sort: sp.get("sort") || "newest",
  };
}

function buildCanonicalQs(f: FilterState): string {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.gender && f.gender !== "ALL") params.set("gender", f.gender);
  if (f.categories.length) params.set("category", f.categories.join(","));
  if (f.brands.length) params.set("brand", f.brands.join(","));
  if (f.sizes.length) params.set("size", f.sizes.join(","));
  if (f.minPrice.trim()) params.set("minPrice", f.minPrice.trim());
  if (f.maxPrice.trim()) params.set("maxPrice", f.maxPrice.trim());
  if (f.sort && f.sort !== "newest") params.set("sort", f.sort);
  return params.toString();
}

export function ShopCatalogClient({
  initialProducts,
  categories,
  initialGender = "ALL",
  hasExplicitUrlGender = false,
}: ShopCatalogClientProps) {
  const searchParams = useSearchParams();
  const urlSearchString = searchParams.toString();
  const { authLoading, genderPreference, setGenderPreference } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";
  const PrevIcon = isEn ? ChevronLeft : ChevronRight;
  const NextIcon = isEn ? ChevronRight : ChevronLeft;

  const [products, setProducts] = useState<ProductCardDTO[]>(initialProducts);
  const [loading, setLoading] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileFiltersOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileFiltersOpen]);

  const initialFilters = useMemo(
    () => parseFiltersFromParams(new URLSearchParams(urlSearchString), initialGender),
    // Run only once on mount; external changes are handled below via urlSearchString
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [q, setQ] = useState(initialFilters.q);
  const [selectedGender, setSelectedGender] = useState<GenderPreference>(
    initialFilters.gender
  );
  const [selectedCats, setSelectedCats] = useState<string[]>(
    initialFilters.categories
  );
  const [selectedBrands, setSelectedBrands] = useState<string[]>(
    initialFilters.brands
  );
  const [selectedSizes, setSelectedSizes] = useState<string[]>(
    initialFilters.sizes
  );
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [sort, setSort] = useState(initialFilters.sort);

  const initialQs = useMemo(
    () => buildCanonicalQs(initialFilters),
    [initialFilters]
  );

  const lastSyncedQsRef = useRef<string>(initialQs);
  const lastFetchedQsRef = useRef<string>(initialQs);
  const userToggledGenderRef = useRef(false);

  useEffect(() => {
    if (authLoading || hasExplicitUrlGender || userToggledGenderRef.current) {
      return;
    }
    if (genderPreference !== selectedGender) {
      Promise.resolve().then(() => {
        setSelectedGender(genderPreference);
      });
    }
  }, [authLoading, hasExplicitUrlGender, genderPreference, selectedGender]);

  useEffect(() => {
    const parsed = parseFiltersFromParams(
      new URLSearchParams(urlSearchString),
      selectedGender
    );
    const incomingQs = buildCanonicalQs(parsed);
    if (incomingQs === lastSyncedQsRef.current) {
      return;
    }

    lastSyncedQsRef.current = incomingQs;
    Promise.resolve().then(() => {
      setQ(parsed.q);
      setSelectedGender(parsed.gender);
      setSelectedCats(parsed.categories);
      setSelectedBrands(parsed.brands);
      setSelectedSizes(parsed.sizes);
      setMinPrice(parsed.minPrice);
      setMaxPrice(parsed.maxPrice);
      setSort(parsed.sort);
      setPage(1);
    });
  }, [urlSearchString, selectedGender]);

  const currentQs = useMemo(
    () =>
      buildCanonicalQs({
        q,
        gender: selectedGender,
        categories: selectedCats,
        brands: selectedBrands,
        sizes: selectedSizes,
        minPrice,
        maxPrice,
        sort,
      }),
    [
      q,
      selectedGender,
      selectedCats,
      selectedBrands,
      selectedSizes,
      minPrice,
      maxPrice,
      sort,
    ]
  );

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
        const serializedAffinity =
          VisitorAffinityTracker.getSerializedHeaderValue();
        const res = await fetch(
          `/api/products${currentQs ? `?${currentQs}` : ""}`,
          {
            signal: controller.signal,
            cache: "no-store",
            headers: serializedAffinity
              ? { "x-mersal-affinity": serializedAffinity }
              : undefined,
          }
        );
        if (res.ok) {
          const data = await res.json();
          setProducts(data.products || []);
          setPage(1);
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

  const handleSelectGender = (nextGender: GenderPreference) => {
    userToggledGenderRef.current = true;
    setSelectedGender(nextGender);
    setPage(1);
    void setGenderPreference(nextGender);
  };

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
    userToggledGenderRef.current = true;
    setQ("");
    setSelectedGender("ALL");
    setSelectedCats([]);
    setSelectedBrands([]);
    setSelectedSizes([]);
    setMinPrice("");
    setMaxPrice("");
    setSort("newest");
    setPage(1);
    void setGenderPreference("ALL");
  };

  const activeFiltersCount =
    (selectedGender !== "ALL" ? 1 : 0) +
    selectedCats.length +
    selectedBrands.length +
    selectedSizes.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (q.trim() ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(products.length / SHOP_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleProducts = products.slice(
    (safePage - 1) * SHOP_PAGE_SIZE,
    safePage * SHOP_PAGE_SIZE
  );

  const goToPage = (target: number) => {
    const next = Math.min(totalPages, Math.max(1, target));
    setPage(next);
    if (typeof window !== "undefined") {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      });
    }
  };

  const filterSidebarContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
        <h3 className="font-extrabold text-sm">
          {isEn ? "Filter Results" : "تصفية النتائج"}
        </h3>
        {activeFiltersCount > 0 && (
          <button
            suppressHydrationWarning
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>
              {isEn
                ? `Clear All (${activeFiltersCount})`
                : `مسح الكل (${activeFiltersCount})`}
            </span>
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-extrabold text-stone-500">
          {isEn ? "Categories" : "الأقسام"}
        </h4>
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
              <span className="font-medium text-stone-800">
                {localize(cat.name, cat.nameEn)}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Size Filter */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">
          {isEn ? "Available Sizes" : "المقاسات المتاحة"}
        </h4>
        <div className="flex flex-wrap gap-2">
          {PRODUCT_SIZES.map((size) => {
            const active = selectedSizes.includes(size);
            return (
              <button
                suppressHydrationWarning
                key={size}
                type="button"
                onClick={() => {
                  if (!active) {
                    VisitorAffinityTracker.recordPreferredSize(size as ProductSize);
                  }
                  toggleItem(selectedSizes, setSelectedSizes, size);
                }}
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

      {/* Price Range */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6]">
        <h4 className="text-xs font-extrabold text-stone-500">
          {isEn ? "Price Range (EGP)" : "نطاق السعر (ج.م)"}
        </h4>
        <div className="grid grid-cols-2 gap-2">
          <input
            suppressHydrationWarning
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder={isEn ? "Min" : "من"}
            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
          />
          <input
            suppressHydrationWarning
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={isEn ? "Max" : "إلى"}
            className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Gender Personalization Segmented Switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={isEn ? "Gender preference" : "تصفية حسب الفئة"}
          className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] p-1"
        >
          {GENDER_PREFERENCES.map((pref) => {
            const active = selectedGender === pref;
            return (
              <button
                key={pref}
                suppressHydrationWarning
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectGender(pref)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#141414] text-white shadow-sm"
                    : "text-stone-600 hover:text-[#141414]"
                }`}
              >
                {getGenderPreferenceLabel(pref, locale)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Header & Search + Sort Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E6E0D6]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
            {isEn ? "MERSAL Catalog" : "منتجات مرسال"}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            {isEn
              ? `Showing ${products.length} items from Egyptian stores (Page ${safePage} of ${totalPages})`
              : `عرض ${products.length} قطعة من أحدث إصدارات المتاجر المصرية (صفحة ${safePage} من ${totalPages})`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              suppressHydrationWarning
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                isEn
                  ? "Search by name, fabric, or store..."
                  : "ابحث بالاسم أو الخامة أو المتجر..."
              }
              className="w-full rounded-full border border-[#E6E0D6] bg-white ps-10 pe-4 py-2.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <select
            suppressHydrationWarning
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-full border border-[#E6E0D6] bg-white px-4 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#141414] cursor-pointer"
          >
            <option value="newest">
              {isEn ? "Sort: Newest" : "الترتيب: الأحدث"}
            </option>
            <option value="price_asc">
              {isEn ? "Price: Low to High" : "الأقل سعراً"}
            </option>
            <option value="price_desc">
              {isEn ? "Price: High to Low" : "الأعلى سعراً"}
            </option>
            <option value="rating">
              {isEn ? "Top Rated" : "الأعلى تقييماً"}
            </option>
          </select>

          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 rounded-full border border-[#141414] bg-[#141414] text-white px-4 py-2.5 text-sm font-bold"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>
              {isEn ? "Filters" : "فلاتر"}{" "}
              {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ""}
            </span>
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
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isEn ? "Filter Products" : "تصفية المنتجات"}
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 z-50 lg:hidden bg-black/50 flex justify-end cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#FAF8F5] w-full max-w-xs h-full overflow-y-auto p-5 space-y-4 cursor-default"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-base">
                  {isEn ? "Filter Products" : "تصفية المنتجات"}
                </span>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label={isEn ? "Close filters" : "إغلاق الفلاتر"}
                  className="p-2 rounded-lg bg-white border border-stone-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {filterSidebarContent}
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full py-3 rounded-full bg-[#141414] text-white font-bold text-sm cursor-pointer"
              >
                {isEn
                  ? `Show Results (${products.length})`
                  : `عرض النتائج (${products.length})`}
              </button>
            </div>
          </div>
        )}

        {/* Grid + Pagination */}
        <div className="lg:col-span-9 space-y-6">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 opacity-70 transition-opacity">
              {visibleProducts.length > 0
                ? visibleProducts.map((product, idx) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      priority={safePage === 1 && idx < 3}
                    />
                  ))
                : Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-square rounded-xl bg-stone-200 animate-pulse"
                    />
                  ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
              <p className="text-lg font-extrabold text-[#141414]">
                {isEn
                  ? "No products match your selected filters"
                  : "لا توجد منتجات مطابقة للفلاتر المختارة"}
              </p>
              <p className="text-sm text-stone-500">
                {isEn
                  ? "Try adjusting your search keywords or removing size/price filters."
                  : "جرّب تعديل كلمة البحث أو إزالة بعض قيود المقاس أو السعر."}
              </p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isEn ? "Reset Filters" : "إعادة ضبط الفلاتر"}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {visibleProducts.map((product, idx) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    priority={safePage === 1 && idx < 3}
                  />
                ))}
              </div>

              <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <span className="text-xs font-bold text-stone-600">
                  {safePage < totalPages
                    ? isEn
                      ? `Page ${safePage} of ${totalPages} — more items ahead`
                      : `يوجد صفحات تالية — أنت في صفحة ${safePage} من ${totalPages}`
                    : isEn
                    ? `Final page (${safePage} of ${totalPages})`
                    : `وصلت لآخر صفحة (${safePage} من ${totalPages})`}
                </span>

                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {safePage > 1 && (
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => goToPage(safePage - 1)}
                        className="px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <PrevIcon className="w-3.5 h-3.5" />
                        <span>{isEn ? "Previous" : "السابق"}</span>
                      </button>
                    )}

                    {(() => {
                      const nums = new Set<number>([1, totalPages]);
                      for (
                        let n = Math.max(1, safePage - 2);
                        n <= Math.min(totalPages, safePage + 2);
                        n++
                      ) {
                        nums.add(n);
                      }
                      const sorted = Array.from(nums).sort((a, b) => a - b);
                      const items: Array<number | "ellipsis"> = [];
                      for (let i = 0; i < sorted.length; i++) {
                        const cur = sorted[i]!;
                        if (i > 0 && cur - sorted[i - 1]! > 1) {
                          items.push("ellipsis");
                        }
                        items.push(cur);
                      }
                      return items.map((item, idx) =>
                        item === "ellipsis" ? (
                          <span
                            key={`el-${idx}`}
                            className="px-2 text-xs font-bold text-stone-400"
                          >
                            ...
                          </span>
                        ) : (
                          <button
                            suppressHydrationWarning
                            key={item}
                            type="button"
                            onClick={() => goToPage(item)}
                            className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${
                              item === safePage
                                ? "bg-[#141414] text-white"
                                : "border border-[#E6E0D6] bg-[#FAF8F5] text-stone-700"
                            }`}
                          >
                            {isEn ? `Page ${item}` : `صفحة ${item}`}
                          </button>
                        )
                      );
                    })()}

                    {safePage < totalPages && (
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => goToPage(safePage + 1)}
                        className="px-3.5 py-1.5 rounded-full bg-[#A45A45] text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>
                          {isEn
                            ? `Next (Page ${safePage + 1})`
                            : `التالي (صفحة ${safePage + 1})`}
                        </span>
                        <NextIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
