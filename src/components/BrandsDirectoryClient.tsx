"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  BadgeCheck,
  Bug,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Star,
  Store,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import {
  formatCurrency,
  getPriceTierLabel,
  getStoreSortLabel,
  getStyleTagLabel,
} from "@/lib/i18n";
import { VisitorAffinityTracker } from "@/lib/ranking/VisitorAffinityTracker";
import type { BrandDirectoryItemDTO } from "@/lib/ranking/StoreRankingService";
import {
  STORE_SORT_OPTIONS,
  isManualSortMode,
  normalizeSortMode,
  normalizeStyleTag,
  type StorePriceTier,
  type StoreSortMode,
} from "@/lib/ranking/ranking_config";

export interface BrandDirectoryMetaDTO {
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sortMode: StoreSortMode;
  personalizationAndPostProcessingBypassed: boolean;
  availableStyleTags: string[];
}

export interface BrandsQueryState {
  sort: StoreSortMode;
  style: string;
  priceTier: "all" | StorePriceTier;
  page: number;
  debugRank: boolean;
}

interface BrandsDirectoryClientProps {
  initialBrands: BrandDirectoryItemDTO[];
  initialMeta: BrandDirectoryMetaDTO;
  initialState: BrandsQueryState;
  isAdmin: boolean;
}

const SESSION_STORAGE_KEY = "mersal_guest_session_v1";

function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "guest-ssr";
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `sess_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "guest-fallback";
  }
}

function jumpToPageTop() {
  if (typeof window === "undefined") return;
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  requestAnimationFrame(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  });
}

function parseStateFromUrlParams(sp: URLSearchParams): BrandsQueryState {
  const sort = normalizeSortMode(sp.get("sort"));
  const rawStyle = sp.get("style")?.trim() ?? "";
  const style =
    rawStyle && rawStyle !== "all" ? normalizeStyleTag(rawStyle) : "all";
  const rawTier = (
    sp.get("price_tier")?.trim() ??
    sp.get("priceTier")?.trim() ??
    ""
  ).toLowerCase();
  const priceTier: "all" | StorePriceTier =
    rawTier === "budget" || rawTier === "mid" || rawTier === "premium"
      ? rawTier
      : "all";
  const rawPage = Number(sp.get("page") ?? "1");
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const debugRank = sp.get("debug_rank") === "1";

  return { sort, style, priceTier, page, debugRank };
}

function makeStateKey(s: BrandsQueryState): string {
  return `${s.sort}|${s.style}|${s.priceTier}|${s.page}|${s.debugRank ? 1 : 0}`;
}

function buildBrandsQueryString(
  s: BrandsQueryState,
  includePageSize?: number
): string {
  const params = new URLSearchParams();
  if (s.sort !== "recommended") params.set("sort", s.sort);
  if (s.style !== "all") params.set("style", s.style);
  if (s.priceTier !== "all") params.set("price_tier", s.priceTier);
  if (s.page > 1) params.set("page", String(s.page));
  if (s.debugRank) params.set("debug_rank", "1");
  if (includePageSize) params.set("pageSize", String(includePageSize));
  return params.toString();
}

export function BrandsDirectoryClient({
  initialBrands,
  initialMeta,
  initialState,
  isAdmin,
}: BrandsDirectoryClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSearchString = searchParams.toString();
  const { cart } = useAuthCart();
  const { locale, t, localize } = useLocale();

  const [brands, setBrands] = useState<BrandDirectoryItemDTO[]>(initialBrands);
  const [meta, setMeta] = useState<BrandDirectoryMetaDTO>(initialMeta);
  const [queryState, setQueryState] = useState<BrandsQueryState>(initialState);
  const [loading, setLoading] = useState(false);

  const lastKeyRef = useRef<string>(makeStateKey(initialState));
  const lastAppliedSigRef = useRef<string>("");
  const abortRef = useRef<AbortController | null>(null);
  const queryStateRef = useRef<BrandsQueryState>(initialState);

  const cartVariantCsv = useMemo(
    () =>
      cart
        .map((item) => item.variantId)
        .slice(0, 30)
        .join(","),
    [cart]
  );

  const fetchBrandsWithState = useCallback(
    async (targetState: BrandsQueryState) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoading(true);

      try {
        const qs = buildBrandsQueryString(targetState, initialMeta.pageSize);
        const headers: Record<string, string> = {
          "x-mersal-session": getOrCreateSessionId(),
        };

        if (!isManualSortMode(targetState.sort)) {
          const serializedAffinity =
            VisitorAffinityTracker.getSerializedHeaderValue();
          if (serializedAffinity) {
            headers["x-mersal-affinity"] = serializedAffinity;
          }
          if (cartVariantCsv) {
            headers["x-mersal-cart"] = cartVariantCsv;
          }
        }

        const res = await fetch(`/api/brands${qs ? `?${qs}` : ""}`, {
          headers,
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.brands) && data.meta) {
          setBrands(data.brands);
          setMeta(data.meta);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // ignore transient network errors
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [cartVariantCsv, initialMeta.pageSize]
  );

  // Hydrate personalized/cart reranking when on `recommended` without causing loops
  useEffect(() => {
    if (isManualSortMode(queryState.sort)) return;
    const profile = VisitorAffinityTracker.getProfile();
    const hasAffinity =
      Boolean(profile.preferred_size) ||
      Object.keys(profile.style_weights).length > 0 ||
      profile.price_tier_counts.budget +
        profile.price_tier_counts.mid +
        profile.price_tier_counts.premium >
        0;

    if (!hasAffinity && !cartVariantCsv) return;

    const sig = `${queryState.sort}|${queryState.style}|${queryState.priceTier}|${queryState.page}|${
      hasAffinity ? VisitorAffinityTracker.getSerializedHeaderValue() : ""
    }|${cartVariantCsv}`;
    if (lastAppliedSigRef.current === sig) return;
    lastAppliedSigRef.current = sig;

    void fetchBrandsWithState(queryState);
  }, [cartVariantCsv, fetchBrandsWithState, queryState]);

  // Sync external URL changes (browser Back/Forward navigation) cleanly
  useEffect(() => {
    const incoming = parseStateFromUrlParams(
      new URLSearchParams(urlSearchString)
    );
    const incomingKey = makeStateKey(incoming);
    if (incomingKey === lastKeyRef.current) {
      return;
    }
    lastKeyRef.current = incomingKey;
    queryStateRef.current = incoming;
    Promise.resolve().then(() => {
      setQueryState(incoming);
      jumpToPageTop();
    });
    void fetchBrandsWithState(incoming);
  }, [urlSearchString, fetchBrandsWithState]);

  const applyStateUpdate = (partial: Partial<BrandsQueryState>) => {
    const isFilterOrSortChange =
      partial.sort !== undefined ||
      partial.style !== undefined ||
      partial.priceTier !== undefined;

    const base = queryStateRef.current;
    const next: BrandsQueryState = {
      ...base,
      ...partial,
      page: isFilterOrSortChange ? 1 : (partial.page ?? base.page),
    };

    const nextKey = makeStateKey(next);
    if (nextKey === lastKeyRef.current) {
      return;
    }

    lastKeyRef.current = nextKey;
    queryStateRef.current = next;
    setQueryState(next);
    jumpToPageTop();

    const qs = buildBrandsQueryString(next);
    router.push(qs ? `/brands?${qs}` : "/brands", { scroll: false });
    void fetchBrandsWithState(next);
  };

  const hasActiveFilters =
    queryState.style !== "all" || queryState.priceTier !== "all";

  const styleChipList = useMemo(() => {
    const base =
      meta.availableStyleTags.length > 0
        ? meta.availableStyleTags
        : [
            "basic",
            "streetwear",
            "oversized",
            "formal",
            "modest",
            "denim",
            "linen",
          ];
    if (queryState.style !== "all" && !base.includes(queryState.style)) {
      return [queryState.style, ...base];
    }
    return base;
  }, [meta.availableStyleTags, queryState.style]);

  const clearFilters = () => {
    applyStateUpdate({ style: "all", priceTier: "all", page: 1 });
  };

  const paginationItems = useMemo(() => {
    const total = meta.totalPages;
    const current = meta.page;
    const nums = new Set<number>([1, total]);
    for (
      let n = Math.max(1, current - 2);
      n <= Math.min(total, current + 2);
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
    return items;
  }, [meta.page, meta.totalPages]);

  const PrevIcon = locale === "en" ? ChevronLeft : ChevronRight;
  const NextIcon = locale === "en" ? ChevronRight : ChevronLeft;

  return (
    <div className="space-y-6">
      {/* Localized Directory Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
            <Store className="w-6 h-6 text-[#A45A45]" />
            <span>{t("brandsTitle")}</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            {t("brandsSubtitle")}
          </p>
        </div>
        <Link
          href="/"
          className="text-xs font-extrabold text-[#141414] hover:text-[#A45A45]"
        >
          {t("backToAllProducts")}
        </Link>
      </div>

      {/* Sort + Count Control Bar */}
      <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-stone-600">
            <span>
              {t("showingStoresLabel")}{" "}
              <strong className="text-[#141414]">{meta.totalCount}</strong>{" "}
              {t("storesParticipatingUnit")}
            </span>
            {meta.totalPages > 1 && (
              <span className="text-stone-400">
                · {t("pageOfLabel", { page: meta.page, total: meta.totalPages })}
              </span>
            )}
            {hasActiveFilters && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 hover:bg-stone-200 text-xs font-extrabold text-[#141414] transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t("clearFilters")}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <label
              htmlFor="brands-sort-select"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-600 shrink-0"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#A45A45]" />
              <span>{t("sortByLabel")}</span>
            </label>
            <select
              suppressHydrationWarning
              id="brands-sort-select"
              value={queryState.sort}
              onChange={(e) =>
                applyStateUpdate({ sort: normalizeSortMode(e.target.value) })
              }
              className="px-3.5 py-2 rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] text-xs sm:text-sm font-extrabold text-[#141414] focus:outline-none focus:border-[#141414] cursor-pointer"
            >
              {STORE_SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {getStoreSortLabel(opt.key, locale)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Quick Filter Chips Bar (Strict Single-Language Labels) */}
        <div className="pt-3 border-t border-stone-100 space-y-2.5">
          {/* Row 1: Style Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-extrabold text-stone-500 shrink-0 me-1">
              {t("styleFilterLabel")}
            </span>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => applyStateUpdate({ style: "all" })}
              className={`px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border transition cursor-pointer ${
                queryState.style === "all"
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
              }`}
            >
              {t("allChip")}
            </button>
            {styleChipList.map((tag) => {
              const active = queryState.style === tag;
              return (
                <button
                  suppressHydrationWarning
                  key={tag}
                  type="button"
                  onClick={() =>
                    applyStateUpdate({ style: active ? "all" : tag })
                  }
                  className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                  }`}
                >
                  {getStyleTagLabel(tag, locale)}
                </button>
              );
            })}
          </div>

          {/* Row 2: Price Tier Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-extrabold text-stone-500 shrink-0 me-1">
              {t("priceTierFilterLabel")}
            </span>
            {(["all", "budget", "mid", "premium"] as const).map((tierKey) => {
              const active = queryState.priceTier === tierKey;
              const label =
                tierKey === "all"
                  ? t("allChip")
                  : getPriceTierLabel(tierKey, locale);
              return (
                <button
                  suppressHydrationWarning
                  key={tierKey}
                  type="button"
                  onClick={() =>
                    applyStateUpdate({
                      priceTier:
                        tierKey === "all"
                          ? "all"
                          : active
                          ? "all"
                          : tierKey,
                    })
                  }
                  className={`px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Admin Debug Mode Summary Strip */}
      {isAdmin && queryState.debugRank && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold">
            <Bug className="w-4 h-4 text-amber-700" />
            <span>{t("adminDebugTitle")}</span>
          </div>
          <div className="font-mono text-[11px]">
            {t("sortModeKeyLabel")} <strong>{meta.sortMode}</strong> ·{" "}
            {t("bypassedKeyLabel")}{" "}
            <strong>
              {meta.personalizationAndPostProcessingBypassed
                ? t("boolTrue")
                : t("boolFalse")}
            </strong>
          </div>
        </div>
      )}

      {/* Stores Grid / Empty State */}
      {brands.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6E0D6] p-10 text-center space-y-4">
          <Store className="w-10 h-10 text-stone-400 mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-extrabold text-[#141414]">
              {t("noStoresTitle")}
            </p>
            <p className="text-xs text-stone-500">{t("noStoresSubtitle")}</p>
          </div>
          <button
            suppressHydrationWarning
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t("clearFilters")}</span>
          </button>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity duration-150 ${
            loading ? "opacity-60 pointer-events-none" : "opacity-100"
          }`}
        >
          {brands.map((store, idx) => {
            const displayStoreName = localize(store.storeName, store.storeNameEn);
            const displayBio = localize(store.bio, store.bioEn);

            return (
              <Link
                key={store.id}
                href={`/brand/${store.slug}`}
                className="group bg-white rounded-2xl border border-[#E6E0D6] p-5 hover:border-[#141414] hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <img
                      src={store.logoUrl}
                      alt={displayStoreName}
                      width={48}
                      height={48}
                      loading={idx < 3 ? "eager" : "lazy"}
                      decoding="async"
                      fetchPriority={idx < 3 ? "high" : undefined}
                      className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-extrabold text-base text-[#141414] group-hover:text-[#A45A45] transition truncate">
                          {displayStoreName}
                        </h2>
                        {store.isVerified && (
                          <BadgeCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mt-0.5">
                        <span>
                          {t("itemsAvailableUnit", { count: store.inStockCount })}
                        </span>
                        {store.verifiedReviewCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#141414]">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>{store.bayesianRating.toFixed(1)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-[10px] font-extrabold">
                            <Sparkles className="w-3 h-3" />
                            <span>{locale === "en" ? "New Brand" : "براند جديد"}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Single-Language Style & Price Tier Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-stone-700">
                      {getStyleTagLabel(store.primaryStyleTag, locale)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-stone-700">
                      {getPriceTierLabel(store.priceTier, locale)}
                    </span>
                    {store.slotType === "explore" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{t("risingStoreBadge")}</span>
                      </span>
                    )}
                    {store.isSponsored && (
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-600">
                        {t("sponsoredStoreBadge")}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                    {displayBio}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-emerald-800">
                      {store.freeShippingThreshold
                        ? t("freeShippingAbove", {
                            amount: formatCurrency(
                              store.freeShippingThreshold,
                              locale
                            ),
                          })
                        : t("flatShippingLabel")}
                    </span>
                    <span className="text-[#141414]">{t("visitStoreLink")}</span>
                  </div>

                  {isAdmin && queryState.debugRank && store.rank_debug && (
                    <div className="pt-2 border-t border-dashed border-amber-300 font-mono text-[10px] text-amber-900 space-y-0.5">
                      <div>
                        slot:{store.rank_debug.slot_type} | final:
                        {store.rank_debug.final_score} | bypass:
                        {String(
                          store.rank_debug.personalization_and_post_processing_bypassed
                        )}
                      </div>
                      <div>
                        base:{store.rank_debug.base_score}×pen:
                        {store.rank_debug.penalty_factor} | boost:+
                        {
                          store.rank_debug.personal_boost_breakdown
                            .total_personal_boost
                        }{" "}
                        | cart:+{store.rank_debug.cart_synergy} | jit:
                        {store.rank_debug.jitter}
                      </div>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Compact Ellipsis Pagination Controls */}
      {meta.totalPages > 1 && (
        <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs sm:text-sm font-bold text-stone-700 text-center sm:text-start">
            {meta.page < meta.totalPages ? (
              <span>
                {t("paginationStatusMore", {
                  page: meta.page,
                  total: meta.totalPages,
                })}
              </span>
            ) : (
              <span>
                {t("paginationStatusLast", {
                  page: meta.page,
                  total: meta.totalPages,
                })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {meta.page > 1 && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => applyStateUpdate({ page: meta.page - 1 })}
                className="px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1 cursor-pointer"
              >
                <PrevIcon className="w-3.5 h-3.5" />
                <span>{t("previousPage")}</span>
              </button>
            )}

            {paginationItems.map((item, idx) =>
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
                  onClick={() => applyStateUpdate({ page: item })}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                    item === meta.page
                      ? "bg-[#141414] text-white"
                      : "bg-[#FAF8F5] border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
                  }`}
                >
                  {t("pageItemPrefix", { page: item })}
                </button>
              )
            )}

            {meta.page < meta.totalPages && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => applyStateUpdate({ page: meta.page + 1 })}
                className="px-4 py-1.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{t("nextPageLabel", { page: meta.page + 1 })}</span>
                <NextIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
