import type {
  CourierName,
  Prisma,
  PrismaClient,
  ProductSize,
} from "@prisma/client";
import type { SizeAvailabilityEntry } from "./OfflineRankingService";
import { round2 } from "./OfflineRankingService";
import {
  parseGenderMixJson,
  type GenderPreference,
  type VendorGenderMix,
} from "@/lib/gender";
import {
  OnlineRerankerService,
  type CartSynergyContext,
  type OnlineRerankOutput,
  type OnlineStoreCandidate,
  type RankDebugEntry,
  type RankSlotType,
  type RankedStoreResult,
} from "./OnlineRerankerService";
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
import { expandBilingualSearchQuery } from "../i18n";

export interface BrandDirectoryItemDTO {
  id: string;
  storeName: string;
  storeNameEn: string | null;
  slug: string;
  logoUrl: string;
  coverUrl: string;
  bio: string;
  bioEn: string | null;
  returnPolicy: string;
  returnPolicyEn: string | null;
  freeShippingThreshold: number | null;
  isVerified: boolean;
  governorate: string;
  productCount: number;
  inStockCount: number;
  activeInStockVariants: number;
  averageRating: number;
  bayesianRating: number;
  reviewCount: number;
  verifiedReviewCount: number;
  completedOrders30d: number;
  medianPrice: number;
  priceTier: StorePriceTier;
  primaryStyleTag: string;
  styleTags: string[];
  genderMix: VendorGenderMix;
  slotType: RankSlotType;
  isSponsored: boolean;
  createdAt: string;
  rank_debug?: RankDebugEntry;
}

export function formatRankedStoreCardDTO(
  item: RankedStoreResult,
  includeDebug: boolean
): BrandDirectoryItemDTO {
  return {
    id: item.store.id,
    storeName: item.store.storeName,
    storeNameEn: item.store.storeNameEn ?? null,
    slug: item.store.slug,
    logoUrl: item.store.logoUrl,
    coverUrl: item.store.coverUrl,
    bio: item.store.bio,
    bioEn: item.store.bioEn ?? null,
    returnPolicy: item.store.returnPolicy,
    returnPolicyEn: item.store.returnPolicyEn ?? null,
    freeShippingThreshold: item.store.freeShippingThreshold,
    isVerified: item.store.isVerified,
    governorate: item.store.governorate,
    productCount: item.store.productCount,
    inStockCount: item.store.inStockCount,
    activeInStockVariants: item.store.activeInStockVariants,
    averageRating: round2(item.store.bayesianRating),
    bayesianRating: round2(item.store.bayesianRating),
    reviewCount: item.store.verifiedReviewCount,
    verifiedReviewCount: item.store.verifiedReviewCount,
    completedOrders30d: item.store.completedOrders30d,
    medianPrice: item.store.medianPrice,
    priceTier: item.store.priceTier,
    primaryStyleTag: item.store.primaryStyleTag,
    styleTags: item.store.styleTags,
    genderMix: item.store.genderMix ?? { MEN: 0, WOMEN: 0, UNISEX: 0 },
    slotType: item.slotType,
    isSponsored: Boolean(item.store.isSponsored),
    createdAt: item.store.createdAt.toISOString(),
    ...(includeDebug ? { rank_debug: item.rankDebug } : {}),
  };
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function resolveCartSynergyFromVariantIds(
  prisma: PrismaClient,
  variantIds: string[]
): Promise<CartSynergyContext> {
  if (!variantIds || variantIds.length === 0) {
    return {};
  }
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds.slice(0, 50) } },
    select: {
      product: {
        select: {
          vendor: {
            select: {
              id: true,
              governorate: true,
              preferredCourier: true,
            },
          },
        },
      },
    },
  });

  const govs = new Set<string>();
  const couriers = new Set<CourierName>();
  const vendorIds = new Set<string>();

  for (const v of variants) {
    const vendor = v.product.vendor;
    vendorIds.add(vendor.id);
    govs.add(vendor.governorate);
    couriers.add(vendor.preferredCourier);
  }

  return {
    governorates: Array.from(govs),
    couriers: Array.from(couriers),
    vendorIdsInCart: Array.from(vendorIds),
  };
}

export interface QueryRankedStoresParams {
  sort?: StoreSortMode | string | null;
  searchQuery?: string | null;
  styleFilter?: string | null;
  priceTierFilter?: StorePriceTier | string | null;
  selectedSize?: ProductSize | null;
  genderPreference?: GenderPreference | null;
  visitorProfile?: VisitorAffinityProfile | null;
  cartVariantIds?: string[];
  cartContext?: CartSynergyContext | null;
  sessionId?: string;
  page?: number;
  pageSize?: number;
  now?: Date;
  config?: RankingConfig;
}

/**
 * Fetches approved stores from DB respecting the strict Default vs Manual Sort rule:
 * - Default (`recommended`): takes top N (`100`) candidates ordered by `effectiveBaseScore DESC`
 * - Manual sorts (`top_rated`, `best_selling`, `newest`, `lowest_price`, `most_stock`):
 *   queries ALL active matching stores (uncapped) so strict sorting is 100% accurate.
 */
export async function queryRankedStoresFromDb(
  prisma: PrismaClient,
  params: QueryRankedStoresParams = {}
): Promise<OnlineRerankOutput> {
  const config = params.config ?? RANKING_CONFIG;
  const sortMode = normalizeSortMode(params.sort);
  const manualMode = isManualSortMode(sortMode);

  // Collect all distinct available style tags from approved stores (for quick filter chips)
  const tagRows = await prisma.vendor.findMany({
    where: { status: "APPROVED" },
    select: { styleTagsJson: true },
  });
  const globalTagCounts = new Map<string, number>();
  for (const row of tagRows) {
    const parsed = safeParseJson<string[]>(row.styleTagsJson, []);
    for (const rawTag of parsed) {
      const norm = normalizeStyleTag(rawTag);
      globalTagCounts.set(norm, (globalTagCounts.get(norm) ?? 0) + 1);
    }
  }
  const availableStyleTags = Array.from(globalTagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);

  const where: Prisma.VendorWhereInput = {
    status: "APPROVED",
  };
  const andClauses: Prisma.VendorWhereInput[] = [];

  if (
    params.priceTierFilter === "budget" ||
    params.priceTierFilter === "mid" ||
    params.priceTierFilter === "premium"
  ) {
    where.priceTier = params.priceTierFilter;
  }

  if (params.styleFilter && params.styleFilter !== "all") {
    const normStyle = normalizeStyleTag(params.styleFilter);
    andClauses.push({
      OR: [
        { primaryStyleTag: normStyle },
        { styleTagsJson: { contains: `"${normStyle}"`, mode: "insensitive" } },
      ],
    });
  }

  if (params.searchQuery && params.searchQuery.trim().length > 0) {
    const expanded = expandBilingualSearchQuery(params.searchQuery);
    const searchOr: Prisma.VendorWhereInput[] = [];
    for (const term of expanded.terms) {
      searchOr.push(
        { storeName: { contains: term, mode: "insensitive" } },
        { storeNameEn: { contains: term, mode: "insensitive" } },
        { bio: { contains: term, mode: "insensitive" } },
        { bioEn: { contains: term, mode: "insensitive" } },
        { slug: { contains: term, mode: "insensitive" } }
      );
    }
    for (const st of expanded.matchedStyleTags) {
      searchOr.push(
        { primaryStyleTag: st },
        { styleTagsJson: { contains: `"${st}"`, mode: "insensitive" } }
      );
    }
    if (searchOr.length > 0) {
      andClauses.push({ OR: searchOr });
    }
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  const dbVendors = await prisma.vendor.findMany({
    where,
    orderBy: manualMode
      ? sortMode === "newest"
        ? { createdAt: "desc" }
        : { effectiveBaseScore: "desc" }
      : { effectiveBaseScore: "desc" },
    ...(manualMode
      ? {}
      : { take: config.onlineReranking.candidateLimit }),
    select: {
      id: true,
      storeName: true,
      storeNameEn: true,
      slug: true,
      logoUrl: true,
      coverUrl: true,
      bio: true,
      bioEn: true,
      returnPolicy: true,
      returnPolicyEn: true,
      freeShippingThreshold: true,
      isVerified: true,
      governorate: true,
      preferredCourier: true,
      createdAt: true,
      baseScore: true,
      penaltyFactor: true,
      effectiveBaseScore: true,
      bayesianRating: true,
      verifiedReviewCount: true,
      completedOrders30d: true,
      inStockCount: true,
      activeInStockVariants: true,
      medianPrice: true,
      priceTier: true,
      primaryStyleTag: true,
      styleTagsJson: true,
      availableSizesJson: true,
      genderMixJson: true,
      impressions30d: true,
      addToCart30d: true,
      ctr30d: true,
      _count: {
        select: { products: { where: { isActive: true } } },
      },
    },
  });

  const candidates: OnlineStoreCandidate[] = dbVendors.map((v) => ({
    id: v.id,
    storeName: v.storeName,
    storeNameEn: v.storeNameEn,
    slug: v.slug,
    logoUrl: v.logoUrl,
    coverUrl: v.coverUrl,
    bio: v.bio,
    bioEn: v.bioEn,
    returnPolicy: v.returnPolicy,
    returnPolicyEn: v.returnPolicyEn,
    freeShippingThreshold: v.freeShippingThreshold,
    isVerified: v.isVerified,
    governorate: v.governorate,
    preferredCourier: v.preferredCourier,
    createdAt: v.createdAt,
    baseScore: v.baseScore,
    penaltyFactor: v.penaltyFactor,
    effectiveBaseScore: v.effectiveBaseScore,
    bayesianRating: v.bayesianRating,
    verifiedReviewCount: v.verifiedReviewCount,
    completedOrders30d: v.completedOrders30d,
    inStockCount: v.inStockCount,
    activeInStockVariants: v.activeInStockVariants,
    medianPrice: v.medianPrice,
    priceTier: v.priceTier,
    primaryStyleTag: v.primaryStyleTag,
    styleTags: safeParseJson<string[]>(v.styleTagsJson, [v.primaryStyleTag]),
    availableSizes: safeParseJson<Record<string, SizeAvailabilityEntry>>(
      v.availableSizesJson,
      {}
    ),
    genderMix: parseGenderMixJson(v.genderMixJson),
    impressions30d: v.impressions30d,
    addToCart30d: v.addToCart30d,
    ctr30d: v.ctr30d,
    productCount: v._count.products,
  }));

  let cartContext = params.cartContext ?? null;
  if (!cartContext && params.cartVariantIds && params.cartVariantIds.length > 0) {
    cartContext = await resolveCartSynergyFromVariantIds(
      prisma,
      params.cartVariantIds
    );
  }

  const reranked = OnlineRerankerService.rerank({
    candidates,
    sort: sortMode,
    styleFilter: params.styleFilter,
    priceTierFilter: params.priceTierFilter,
    selectedSize: params.selectedSize,
    genderPreference: params.genderPreference ?? "ALL",
    visitorProfile: params.visitorProfile,
    cartContext,
    sessionId: params.sessionId,
    page: params.page,
    pageSize: params.pageSize,
    now: params.now,
    config,
  });

  return {
    ...reranked,
    availableStyleTags,
  };
}
