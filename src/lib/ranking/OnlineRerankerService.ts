import type { CourierName, ProductSize } from "@prisma/client";
import type { GenderPreference, VendorGenderMix } from "@/lib/gender";
import type { SizeAvailabilityEntry } from "./OfflineRankingService";
import { round2, round4, clamp } from "./OfflineRankingService";
import {
  RANKING_CONFIG,
  isManualSortMode,
  normalizeSortMode,
  normalizeStyleTag,
  type RankingConfig,
  type StorePriceTier,
  type StoreSortMode,
} from "./ranking_config";
import type { VisitorAffinityProfile } from "./VisitorAffinityTracker";

export interface OnlineStoreCandidate {
  id: string;
  storeName: string;
  storeNameEn?: string | null;
  slug: string;
  logoUrl: string;
  coverUrl: string;
  bio: string;
  bioEn?: string | null;
  returnPolicy: string;
  returnPolicyEn?: string | null;
  freeShippingThreshold: number | null;
  isVerified: boolean;
  governorate: string;
  preferredCourier: CourierName;
  createdAt: Date;
  baseScore: number;
  penaltyFactor: number;
  effectiveBaseScore: number;
  bayesianRating: number;
  verifiedReviewCount: number;
  completedOrders30d: number;
  inStockCount: number;
  activeInStockVariants: number;
  medianPrice: number;
  priceTier: StorePriceTier;
  primaryStyleTag: string;
  styleTags: string[];
  availableSizes: Record<string, SizeAvailabilityEntry>;
  genderMix?: VendorGenderMix;
  impressions30d: number;
  addToCart30d: number;
  ctr30d: number;
  productCount: number;
  isSponsored?: boolean;
}

export interface CartSynergyContext {
  governorates?: string[];
  couriers?: CourierName[];
  vendorIdsInCart?: string[];
}

export type RankSlotType = "organic" | "explore" | "sponsored";

export interface RankDebugEntry {
  sort_mode: StoreSortMode;
  personalization_and_post_processing_bypassed: boolean;
  base_score: number;
  penalty_factor: number;
  effective_base_score: number;
  bayesian_rating: number;
  verified_review_count: number;
  completed_orders_30d: number;
  median_price: number;
  in_stock_count: number;
  personal_boost_breakdown: {
    size_boost: number;
    price_tier_boost: number;
    style_boost: number;
    gender_boost?: number;
    total_personal_boost: number;
  };
  cart_synergy: number;
  jitter: number;
  slot_type: RankSlotType;
  final_score: number;
}

export interface RankedStoreResult {
  store: OnlineStoreCandidate;
  slotType: RankSlotType;
  finalScore: number;
  rankDebug: RankDebugEntry;
}

export interface OnlineRerankInput {
  candidates: OnlineStoreCandidate[];
  sort?: StoreSortMode | string | null;
  styleFilter?: string | null;
  priceTierFilter?: StorePriceTier | string | null;
  selectedSize?: ProductSize | null;
  genderPreference?: GenderPreference | null;
  visitorProfile?: VisitorAffinityProfile | null;
  cartContext?: CartSynergyContext | null;
  sessionId?: string;
  now?: Date;
  page?: number;
  pageSize?: number;
  sponsoredStores?: OnlineStoreCandidate[];
  config?: RankingConfig;
}

export interface OnlineRerankOutput {
  sortMode: StoreSortMode;
  personalizationAndPostProcessingBypassed: boolean;
  totalMatchingCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: RankedStoreResult[];
  allOrderedItems: RankedStoreResult[];
  availableStyleTags: string[];
}

/**
 * Deterministic 32-bit FNV-1a hash mapped to [-1, +1] for session+hour-stable jitter.
 */
export function computeDeterministicJitter(
  sessionId: string,
  hourKey: string,
  storeId: string,
  amplitude: number
): number {
  if (amplitude <= 0) return 0;
  const seed = `${sessionId}:${hourKey}:${storeId}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unit = (hash >>> 0) / 0xffffffff; // [0, 1]
  const signed = unit * 2 - 1; // [-1, 1]
  return round4(signed * amplitude);
}

export function getHourBucketKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getUTCDate()).padStart(2, "0")}T${String(
    now.getUTCHours()
  ).padStart(2, "0")}`;
}

function computeSizeBoost(
  store: OnlineStoreCandidate,
  size: ProductSize | null | undefined,
  config: RankingConfig
): number {
  if (!size) return 0;
  const entry = store.availableSizes[size];
  if (!entry || entry.totalProducts <= 0) {
    return 0;
  }
  const { sizeMatchBoost, sizeOutOfStockPenalty } = config.onlineReranking.weights;
  if (entry.inStockRatio >= 0.5) {
    return round4(sizeMatchBoost * entry.inStockRatio);
  }
  if (entry.inStockRatio < 0.25) {
    return sizeOutOfStockPenalty;
  }
  return 0;
}

function computePriceTierBoost(
  store: OnlineStoreCandidate,
  profile: VisitorAffinityProfile | null | undefined,
  config: RankingConfig
): number {
  if (!profile) return 0;
  const counts = profile.price_tier_counts;
  const total = counts.budget + counts.mid + counts.premium;
  if (total < 1) return 0;
  const tierWeight = counts[store.priceTier] ?? 0;
  const share = tierWeight / total;
  if (share < 0.35) return 0;
  return round4(config.onlineReranking.weights.priceTierMatchBoost * share);
}

function computeStyleBoost(
  store: OnlineStoreCandidate,
  profile: VisitorAffinityProfile | null | undefined,
  config: RankingConfig
): number {
  if (!profile) return 0;
  const weights = profile.style_weights;
  const entries = Object.entries(weights);
  if (entries.length === 0) return 0;

  let maxVisitorWeight = 0;
  for (const [, w] of entries) {
    if (w > maxVisitorWeight) maxVisitorWeight = w;
  }
  if (maxVisitorWeight <= 0) return 0;

  let matchedSum = 0;
  for (const rawTag of store.styleTags) {
    const tag = normalizeStyleTag(rawTag);
    matchedSum += weights[tag] ?? 0;
  }
  if (matchedSum <= 0) return 0;
  const ratio = clamp(matchedSum / maxVisitorWeight, 0, 1);
  return round4(config.onlineReranking.weights.styleMatchMaxBoost * ratio);
}

function computeGenderBoost(
  store: OnlineStoreCandidate,
  genderPref: GenderPreference | null | undefined,
  profile: VisitorAffinityProfile | null | undefined,
  config: RankingConfig
): number {
  const mix = store.genderMix;
  if (!mix) return 0;
  const totalInv = mix.MEN + mix.WOMEN + mix.UNISEX;
  if (totalInv <= 0) return 0;

  if (genderPref === "MEN" || genderPref === "WOMEN") {
    const directCount = mix[genderPref];
    const unisexCount = mix.UNISEX;
    if (directCount === 0 && unisexCount === 0) {
      return config.onlineReranking.weights.genderZeroInventoryPenalty;
    }
    const directShare = directCount / totalInv;
    const relevantShare = clamp((directCount + unisexCount * 0.55) / totalInv, 0, 1);
    const factor = clamp(0.55 * directShare + 0.45 * relevantShare, 0.15, 1);
    return round4(config.onlineReranking.weights.genderMatchBoost * factor);
  }

  // Subtle implicit gender lift in ALL mode ONLY when visitor has explicit gender clicks/ATC
  const gw = profile?.gender_weights;
  if (!gw) return 0;
  const menW = gw.MEN ?? 0;
  const womenW = gw.WOMEN ?? 0;
  const totalW = menW + womenW;
  if (totalW < 2 || Math.abs(menW - womenW) < 1) return 0;

  const dominant = menW > womenW ? "MEN" : "WOMEN";
  const confidence = clamp(Math.abs(menW - womenW) / totalW, 0, 1);
  const domShare = clamp((mix[dominant] + mix.UNISEX * 0.4) / totalInv, 0, 1);
  return round4(
    config.onlineReranking.weights.implicitGenderAffinityMaxBoost *
      confidence *
      domShare
  );
}

function computeCartSynergy(
  store: OnlineStoreCandidate,
  cartContext: CartSynergyContext | null | undefined,
  config: RankingConfig
): number {
  if (!cartContext) return 0;
  const govs = cartContext.governorates ?? [];
  const couriers = cartContext.couriers ?? [];
  if (govs.length === 0 && couriers.length === 0) return 0;

  // Give synergy boost to stores sharing shipping zone/governorate or carrier
  let synergy = 0;
  if (govs.includes(store.governorate)) {
    synergy += config.onlineReranking.weights.cartSynergyGovernorateBoost;
  }
  if (couriers.includes(store.preferredCourier)) {
    synergy += config.onlineReranking.weights.cartSynergyCourierBoost;
  }
  return round4(synergy);
}

/**
 * Combines 80/20 Explore Slot pinning (cards #3 and #7 on page 1) with the
 * Diversity Rule (max 2 consecutive stores sharing primaryStyleTag) so neither
 * pass breaks the other's invariant.
 */
function placeExploreAndApplyDiversity(
  ordered: RankedStoreResult[],
  config: RankingConfig
): RankedStoreResult[] {
  const {
    pageOneIndices,
    maxImpressionsForRising,
    minCtrOrConversionLiftRatio,
    requireZeroPenalty,
  } = config.onlineReranking.exploreSlots;
  const maxConsecutive = Math.max(
    1,
    config.onlineReranking.diversity.maxConsecutiveSamePrimaryStyle
  );

  if (ordered.length === 0) return ordered;

  const avgCtr =
    ordered.reduce((sum, item) => sum + item.store.ctr30d, 0) / ordered.length;
  const avgOrders =
    ordered.reduce((sum, item) => sum + item.store.completedOrders30d, 0) /
    ordered.length;

  const isRising = (item: RankedStoreResult): boolean => {
    if (requireZeroPenalty && item.store.penaltyFactor < 0.99) return false;
    const isLowImpression = item.store.impressions30d <= maxImpressionsForRising;
    const hasAboveAvgEngage =
      (item.store.ctr30d > 0 &&
        item.store.ctr30d >= avgCtr * minCtrOrConversionLiftRatio) ||
      (item.store.completedOrders30d > 0 &&
        item.store.completedOrders30d >= avgOrders * 0.8);
    return isLowImpression && hasAboveAvgEngage;
  };

  const pageSize = config.onlineReranking.pageSize;
  const pickedIds = new Set<string>();
  const pinnedExploreMap = new Map<number, RankedStoreResult>();

  if (ordered.length > 2) {
    for (const targetPos of pageOneIndices) {
      if (targetPos >= ordered.length) continue;
      const risingOutsidePageOne = ordered.filter(
        (item, idx) =>
          idx >= pageSize && !pickedIds.has(item.store.id) && isRising(item)
      );
      const risingBelowSlot = ordered.filter(
        (item, idx) =>
          idx > targetPos && !pickedIds.has(item.store.id) && isRising(item)
      );
      const pool =
        risingOutsidePageOne.length > 0 ? risingOutsidePageOne : risingBelowSlot;
      if (pool.length === 0) break;

      const chosen = pool[0]!;
      pickedIds.add(chosen.store.id);
      pinnedExploreMap.set(targetPos, {
        ...chosen,
        slotType: "explore",
        rankDebug: {
          ...chosen.rankDebug,
          slot_type: "explore",
        },
      });
    }
  }

  const pool = ordered.filter((item) => !pickedIds.has(item.store.id));
  const output: RankedStoreResult[] = [];

  const getTrailingBlockedStyle = (
    items: RankedStoreResult[],
    nextIndex: number
  ): string | null => {
    if (items.length >= maxConsecutive) {
      const tailStyle = items[items.length - 1]!.store.primaryStyleTag;
      let allSame = true;
      for (let i = 1; i <= maxConsecutive; i++) {
        if (items[items.length - i]!.store.primaryStyleTag !== tailStyle) {
          allSame = false;
          break;
        }
      }
      if (allSame) return tailStyle;
    }

    // Lookahead to prevent colliding with a pinned Explore slot right after this slot
    const upcomingPinned = pinnedExploreMap.get(nextIndex + 1);
    if (upcomingPinned && maxConsecutive >= 2 && items.length >= maxConsecutive - 1) {
      const pinnedStyle = upcomingPinned.store.primaryStyleTag;
      let prevAllMatchPinned = true;
      for (let i = 1; i <= maxConsecutive - 1; i++) {
        if (items[items.length - i]!.store.primaryStyleTag !== pinnedStyle) {
          prevAllMatchPinned = false;
          break;
        }
      }
      if (prevAllMatchPinned) return pinnedStyle;
    }

    return null;
  };

  while (pool.length > 0 || pinnedExploreMap.has(output.length)) {
    const pinnedHere = pinnedExploreMap.get(output.length);
    if (pinnedHere) {
      output.push(pinnedHere);
      continue;
    }

    const blockedStyle = getTrailingBlockedStyle(output, output.length);
    if (!blockedStyle) {
      output.push(pool.shift()!);
      continue;
    }

    const altIndex = pool.findIndex(
      (item) => item.store.primaryStyleTag !== blockedStyle
    );
    if (altIndex === -1) {
      output.push(pool.shift()!);
    } else {
      const [chosen] = pool.splice(altIndex, 1);
      output.push(chosen!);
    }
  }

  return output;
}

/**
 * Ensures no more than `maxConsecutive` adjacent stores share `primaryStyleTag`,
 * while minimally perturbing the ranked order.
 */
export function applyDiversityRule(
  ordered: RankedStoreResult[],
  maxConsecutive: number
): RankedStoreResult[] {
  if (ordered.length <= maxConsecutive || maxConsecutive < 1) {
    return ordered;
  }

  const pool = [...ordered];
  const output: RankedStoreResult[] = [];

  while (pool.length > 0) {
    let blockedStyle: string | null = null;
    if (output.length >= maxConsecutive) {
      const tailStyle = output[output.length - 1]!.store.primaryStyleTag;
      let allSame = true;
      for (let i = 1; i <= maxConsecutive; i++) {
        if (output[output.length - i]!.store.primaryStyleTag !== tailStyle) {
          allSame = false;
          break;
        }
      }
      if (allSame) {
        blockedStyle = tailStyle;
      }
    }

    if (!blockedStyle) {
      output.push(pool.shift()!);
      continue;
    }

    const altIndex = pool.findIndex(
      (item) => item.store.primaryStyleTag !== blockedStyle
    );
    if (altIndex === -1) {
      output.push(pool.shift()!);
    } else {
      const [chosen] = pool.splice(altIndex, 1);
      output.push(chosen!);
    }
  }

  return output;
}

/**
 * Clean Sponsored Slot injection hook: injects labeled sponsored entries at
 * designated slot positions without altering organic ranking scores.
 */
export function mergeSponsoredSlots(
  organicList: RankedStoreResult[],
  sponsoredStores: OnlineStoreCandidate[],
  slotIndices: readonly number[],
  sortMode: StoreSortMode
): RankedStoreResult[] {
  if (!sponsoredStores || sponsoredStores.length === 0 || slotIndices.length === 0) {
    return organicList;
  }
  const existingIds = new Set(organicList.map((r) => r.store.id));
  const result = [...organicList];
  let sponsoredCursor = 0;

  for (const targetIdx of slotIndices) {
    while (
      sponsoredCursor < sponsoredStores.length &&
      existingIds.has(sponsoredStores[sponsoredCursor]!.id)
    ) {
      sponsoredCursor++;
    }
    if (sponsoredCursor >= sponsoredStores.length) break;
    const sp = sponsoredStores[sponsoredCursor++]!;
    existingIds.add(sp.id);

    const insertAt = Math.min(targetIdx, result.length);
    result.splice(insertAt, 0, {
      store: { ...sp, isSponsored: true },
      slotType: "sponsored",
      finalScore: round2(sp.effectiveBaseScore),
      rankDebug: {
        sort_mode: sortMode,
        personalization_and_post_processing_bypassed: false,
        base_score: sp.baseScore,
        penalty_factor: sp.penaltyFactor,
        effective_base_score: sp.effectiveBaseScore,
        bayesian_rating: sp.bayesianRating,
        verified_review_count: sp.verifiedReviewCount,
        completed_orders_30d: sp.completedOrders30d,
        median_price: sp.medianPrice,
        in_stock_count: sp.inStockCount,
        personal_boost_breakdown: {
          size_boost: 0,
          price_tier_boost: 0,
          style_boost: 0,
          total_personal_boost: 0,
        },
        cart_synergy: 0,
        jitter: 0,
        slot_type: "sponsored",
        final_score: round2(sp.effectiveBaseScore),
      },
    });
  }

  return result;
}

function compareManualSort(
  a: OnlineStoreCandidate,
  b: OnlineStoreCandidate,
  sortMode: StoreSortMode
): number {
  switch (sortMode) {
    case "top_rated": {
      if (b.bayesianRating !== a.bayesianRating) {
        return b.bayesianRating - a.bayesianRating;
      }
      if (b.verifiedReviewCount !== a.verifiedReviewCount) {
        return b.verifiedReviewCount - a.verifiedReviewCount;
      }
      if (b.effectiveBaseScore !== a.effectiveBaseScore) {
        return b.effectiveBaseScore - a.effectiveBaseScore;
      }
      return a.id.localeCompare(b.id);
    }
    case "best_selling": {
      if (b.completedOrders30d !== a.completedOrders30d) {
        return b.completedOrders30d - a.completedOrders30d;
      }
      if (b.effectiveBaseScore !== a.effectiveBaseScore) {
        return b.effectiveBaseScore - a.effectiveBaseScore;
      }
      return a.id.localeCompare(b.id);
    }
    case "newest": {
      const diff = b.createdAt.getTime() - a.createdAt.getTime();
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    }
    case "lowest_price": {
      const aAvailable = a.inStockCount > 0 && a.medianPrice > 0;
      const bAvailable = b.inStockCount > 0 && b.medianPrice > 0;
      if (aAvailable !== bAvailable) {
        return aAvailable ? -1 : 1; // Push 0 in-stock stores strictly to the bottom
      }
      if (aAvailable && bAvailable && a.medianPrice !== b.medianPrice) {
        return a.medianPrice - b.medianPrice;
      }
      if (b.effectiveBaseScore !== a.effectiveBaseScore) {
        return b.effectiveBaseScore - a.effectiveBaseScore;
      }
      return a.id.localeCompare(b.id);
    }
    case "most_stock": {
      if (b.inStockCount !== a.inStockCount) {
        return b.inStockCount - a.inStockCount;
      }
      if (b.activeInStockVariants !== a.activeInStockVariants) {
        return b.activeInStockVariants - a.activeInStockVariants;
      }
      if (b.effectiveBaseScore !== a.effectiveBaseScore) {
        return b.effectiveBaseScore - a.effectiveBaseScore;
      }
      return a.id.localeCompare(b.id);
    }
    default:
      return b.effectiveBaseScore - a.effectiveBaseScore || a.id.localeCompare(b.id);
  }
}

export const OnlineRerankerService = {
  rerank(input: OnlineRerankInput): OnlineRerankOutput {
    const config = input.config ?? RANKING_CONFIG;
    const sortMode = normalizeSortMode(input.sort);
    const manualBypass = isManualSortMode(sortMode);

    // Collect available style tags across all unfiltered candidates for filter chips UI
    const allTagCounts = new Map<string, number>();
    for (const c of input.candidates) {
      for (const t of c.styleTags) {
        const norm = normalizeStyleTag(t);
        allTagCounts.set(norm, (allTagCounts.get(norm) ?? 0) + 1);
      }
    }
    const availableStyleTags = Array.from(allTagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);

    // Apply style & price_tier filters identically for BOTH default and manual sorts
    let filtered = [...input.candidates];
    if (input.styleFilter && input.styleFilter !== "all") {
      const targetStyle = normalizeStyleTag(input.styleFilter);
      filtered = filtered.filter(
        (c) =>
          c.primaryStyleTag === targetStyle ||
          c.styleTags.some((t) => normalizeStyleTag(t) === targetStyle)
      );
    }
    if (
      input.priceTierFilter === "budget" ||
      input.priceTierFilter === "mid" ||
      input.priceTierFilter === "premium"
    ) {
      filtered = filtered.filter((c) => c.priceTier === input.priceTierFilter);
    }

    let orderedResults: RankedStoreResult[];

    if (manualBypass) {
      // CASE B: Strict deterministic manual sort across ALL matching stores.
      // Bypasses 100-candidate cap, PersonalBoost, CartSynergy, Jitter, Explore, Diversity.
      filtered.sort((a, b) => compareManualSort(a, b, sortMode));
      orderedResults = filtered.map((store) => ({
        store,
        slotType: "organic",
        finalScore:
          sortMode === "top_rated"
            ? round4(store.bayesianRating)
            : sortMode === "best_selling"
            ? store.completedOrders30d
            : sortMode === "newest"
            ? store.createdAt.getTime()
            : sortMode === "lowest_price"
            ? store.medianPrice
            : store.inStockCount,
        rankDebug: {
          sort_mode: sortMode,
          personalization_and_post_processing_bypassed: true,
          base_score: store.baseScore,
          penalty_factor: store.penaltyFactor,
          effective_base_score: store.effectiveBaseScore,
          bayesian_rating: store.bayesianRating,
          verified_review_count: store.verifiedReviewCount,
          completed_orders_30d: store.completedOrders30d,
          median_price: store.medianPrice,
          in_stock_count: store.inStockCount,
          personal_boost_breakdown: {
            size_boost: 0,
            price_tier_boost: 0,
            style_boost: 0,
            gender_boost: 0,
            total_personal_boost: 0,
          },
          cart_synergy: 0,
          jitter: 0,
          slot_type: "organic",
          final_score:
            sortMode === "top_rated"
              ? round4(store.bayesianRating)
              : sortMode === "best_selling"
              ? store.completedOrders30d
              : sortMode === "newest"
              ? store.createdAt.getTime()
              : sortMode === "lowest_price"
              ? store.medianPrice
              : store.inStockCount,
        },
      }));
    } else {
      // CASE A: Full Two-Layer Ranking Pipeline (`sort=recommended`)
      const topCandidates = [...filtered]
        .sort(
          (a, b) =>
            b.effectiveBaseScore - a.effectiveBaseScore || a.id.localeCompare(b.id)
        )
        .slice(0, config.onlineReranking.candidateLimit);

      const now = input.now ?? new Date();
      const hourKey = getHourBucketKey(now);
      const sessionId = input.sessionId || "guest-session";
      const effectiveSize =
        input.selectedSize ?? input.visitorProfile?.preferred_size ?? null;

      const scored: RankedStoreResult[] = topCandidates.map((store) => {
        const sizeBoost = computeSizeBoost(store, effectiveSize, config);
        const priceTierBoost = computePriceTierBoost(
          store,
          input.visitorProfile,
          config
        );
        const styleBoost = computeStyleBoost(store, input.visitorProfile, config);
        const genderBoost = computeGenderBoost(
          store,
          input.genderPreference,
          input.visitorProfile,
          config
        );
        const totalPersonalBoost = round4(
          sizeBoost + priceTierBoost + styleBoost + genderBoost
        );
        const cartSynergy = computeCartSynergy(store, input.cartContext, config);
        const jitter = computeDeterministicJitter(
          sessionId,
          hourKey,
          store.id,
          config.onlineReranking.weights.jitterAmplitude
        );

        const multiplier = Math.max(
          0.1,
          1 + totalPersonalBoost + cartSynergy + jitter
        );
        const finalScore = round2(store.baseScore * store.penaltyFactor * multiplier);

        return {
          store,
          slotType: "organic",
          finalScore,
          rankDebug: {
            sort_mode: "recommended",
            personalization_and_post_processing_bypassed: false,
            base_score: store.baseScore,
            penalty_factor: store.penaltyFactor,
            effective_base_score: store.effectiveBaseScore,
            bayesian_rating: store.bayesianRating,
            verified_review_count: store.verifiedReviewCount,
            completed_orders_30d: store.completedOrders30d,
            median_price: store.medianPrice,
            in_stock_count: store.inStockCount,
            personal_boost_breakdown: {
              size_boost: sizeBoost,
              price_tier_boost: priceTierBoost,
              style_boost: styleBoost,
              gender_boost: genderBoost,
              total_personal_boost: totalPersonalBoost,
            },
            cart_synergy: cartSynergy,
            jitter,
            slot_type: "organic",
            final_score: finalScore,
          },
        };
      });

      scored.sort(
        (a, b) =>
          b.finalScore - a.finalScore ||
          b.store.effectiveBaseScore - a.store.effectiveBaseScore ||
          a.store.id.localeCompare(b.store.id)
      );

      const withExploreAndDiversity = placeExploreAndApplyDiversity(
        scored,
        config
      );
      orderedResults = mergeSponsoredSlots(
        withExploreAndDiversity,
        input.sponsoredStores ?? [],
        config.onlineReranking.sponsoredSlotsHook.slotIndices,
        "recommended"
      );
    }

    const totalMatchingCount = orderedResults.length;
    const pageSize = Math.max(
      1,
      input.pageSize ?? config.onlineReranking.pageSize
    );
    const totalPages = Math.max(1, Math.ceil(totalMatchingCount / pageSize));
    const page = clamp(Math.floor(input.page ?? 1), 1, totalPages);
    const startIdx = (page - 1) * pageSize;
    const items = orderedResults.slice(startIdx, startIdx + pageSize);

    return {
      sortMode,
      personalizationAndPostProcessingBypassed: manualBypass,
      totalMatchingCount,
      page,
      pageSize,
      totalPages,
      items,
      allOrderedItems: orderedResults,
      availableStyleTags,
    };
  },
};
