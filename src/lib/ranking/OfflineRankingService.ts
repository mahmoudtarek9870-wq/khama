import type {
  OrderStatus,
  PaymentStatus,
  PrismaClient,
  ProductSize,
  ReturnStatus,
  StoreMetricType,
  UserRole,
  VendorOrderStatus,
} from "@prisma/client";
import {
  normalizeProductGender,
  type ProductGender,
  type VendorGenderMix,
} from "@/lib/gender";
import {
  ALL_SIZES,
  RANKING_CONFIG,
  normalizeStyleTag,
  type RankingConfig,
  type StorePriceTier,
} from "./ranking_config";

export interface OfflineProductInput {
  id: string;
  title: string;
  description: string;
  categorySlug: string;
  gender?: ProductGender;
  basePrice: number;
  sizeChartJson: string;
  isActive: boolean;
  createdAt: Date;
  variants: Array<{
    size: ProductSize;
    stockQuantity: number;
    priceOverride: number | null;
  }>;
  reviews: Array<{
    id: string;
    customerId: string;
    rating: number;
    createdAt: Date;
  }>;
}

export interface OfflineOrderInput {
  id: string;
  customerId: string;
  vendorOrderStatus: VendorOrderStatus;
  parentOrderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
  confirmedAt: Date | null;
  readyAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelReason: string | null;
  cancelledByUserRole: UserRole | null;
  cancelledAfterConfirm: boolean;
  returnRequests: Array<{
    id: string;
    reason: string;
    reasonCode: string | null;
    status: ReturnStatus;
    createdAt: Date;
  }>;
}

export interface OfflineMetricEventInput {
  eventType: StoreMetricType;
  createdAt: Date;
}

export interface OfflineStoreInput {
  id: string;
  slug: string;
  storeName: string;
  bio: string;
  createdAt: Date;
  primaryStyleTagOverride?: string | null;
  styleTagsOverride?: string[] | null;
  products: OfflineProductInput[];
  orders: OfflineOrderInput[];
  metricEvents: OfflineMetricEventInput[];
}

export interface SizeAvailabilityEntry {
  inStockProducts: number;
  totalProducts: number;
  inStockRatio: number;
  totalUnits: number;
}

export interface OfflineScoreBreakdown {
  fulfillmentScore: number;
  conversionScore: number;
  bayesianScore: number;
  activityStockScore: number;
  coldStartScore: number;
  merchantFaultReturnsCount: number;
  ignoredBuyerCodRejectionsCount: number;
  postConfirmationStockCancellations: number;
  rawVerifiedReviewsCount: number;
  deduplicatedVerifiedReviewsCount: number;
}

export interface OfflineStoreScoreOutput {
  vendorId: string;
  baseScore: number;
  penaltyFactor: number;
  effectiveBaseScore: number;
  bayesianRating: number;
  verifiedReviewCount: number;
  completedOrders30d: number;
  completedOrdersLifetime: number;
  inStockCount: number;
  activeInStockVariants: number;
  medianPrice: number;
  priceTier: StorePriceTier;
  primaryStyleTag: string;
  styleTags: string[];
  availableSizes: Record<string, SizeAvailabilityEntry>;
  genderMix: VendorGenderMix;
  impressions30d: number;
  addToCart30d: number;
  ctr30d: number;
  penaltyExpiresAt: Date | null;
  penaltyReason: string | null;
  breakdown: OfflineScoreBreakdown;
}

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export type ReturnClassification =
  | "BUYER_UNJUSTIFIED"
  | "MERCHANT_FAULT"
  | "NEUTRAL";

/**
 * Distinguishes merchant-fault quality/sizing/damage returns from unjustified
 * buyer COD rejections so merchants are never penalized for buyer refusals.
 */
export function classifyReturnReason(
  reasonCode: string | null | undefined,
  reasonText: string | null | undefined,
  config: RankingConfig = RANKING_CONFIG
): ReturnClassification {
  const code = (reasonCode ?? "").trim().toUpperCase();
  const text = (reasonText ?? "").trim().toLowerCase();

  if (
    code &&
    config.returnClassification.buyerUnjustifiedCodes.some(
      (c) => c.toUpperCase() === code
    )
  ) {
    return "BUYER_UNJUSTIFIED";
  }

  if (
    text &&
    config.returnClassification.buyerUnjustifiedKeywords.some((kw) =>
      text.includes(kw.toLowerCase())
    )
  ) {
    return "BUYER_UNJUSTIFIED";
  }

  if (
    code &&
    config.returnClassification.merchantFaultCodes.some(
      (c) => c.toUpperCase() === code
    )
  ) {
    return "MERCHANT_FAULT";
  }

  if (
    text &&
    config.returnClassification.merchantFaultKeywords.some((kw) =>
      text.includes(kw.toLowerCase())
    )
  ) {
    return "MERCHANT_FAULT";
  }

  return "NEUTRAL";
}

export function isBuyerUnjustifiedCancel(order: OfflineOrderInput): boolean {
  const reason = (order.cancelReason ?? "").toLowerCase();
  if (
    reason.includes("cod_rejection") ||
    reason.includes("buyer_rejected") ||
    reason.includes("رفض الاستلام") ||
    reason.includes("رفض الدفع")
  ) {
    return true;
  }
  return order.cancelledByUserRole === "CUSTOMER" && !order.cancelledAfterConfirm;
}

export function isDeliveredAndPaidOrder(order: OfflineOrderInput): boolean {
  return (
    order.vendorOrderStatus === "DELIVERED" && order.paymentStatus === "PAID"
  );
}

/**
 * Anti-gaming filter: caps positive signals per customer per store within any
 * rolling `windowDays` period to at most `maxPerWindow` accepted items.
 */
export function capPositiveSignalsByWindow<
  T extends { customerId: string; createdAt: Date },
>(events: T[], windowDays: number, maxPerWindow: number): T[] {
  const windowMs = windowDays * MS_PER_DAY;
  const byCustomer = new Map<string, T[]>();
  for (const ev of events) {
    const list = byCustomer.get(ev.customerId) ?? [];
    list.push(ev);
    byCustomer.set(ev.customerId, list);
  }

  const accepted: T[] = [];
  for (const list of byCustomer.values()) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const keptInCurrentWindow: number[] = [];
    for (const item of list) {
      const ts = item.createdAt.getTime();
      while (
        keptInCurrentWindow.length > 0 &&
        ts - keptInCurrentWindow[0]! >= windowMs
      ) {
        keptInCurrentWindow.shift();
      }
      if (keptInCurrentWindow.length < maxPerWindow) {
        keptInCurrentWindow.push(ts);
        accepted.push(item);
      }
    }
  }
  return accepted;
}

/**
 * Bayesian weighted average: Score = ((v * R) + (m * C)) / (v + m)
 */
export function computeBayesianAverage(
  reviewCountV: number,
  storeAvgR: number,
  globalAvgC: number,
  confidenceM: number
): number {
  const safeM = Math.max(0, confidenceM);
  const denom = reviewCountV + safeM;
  if (denom <= 0) return globalAvgC;
  return (reviewCountV * storeAvgR + safeM * globalAvgC) / denom;
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function determinePriceTier(
  medianPrice: number,
  config: RankingConfig = RANKING_CONFIG
): StorePriceTier {
  if (medianPrice <= 0) return "mid";
  if (medianPrice <= config.priceTiers.budgetMaxMedianEgp) return "budget";
  if (medianPrice <= config.priceTiers.midMaxMedianEgp) return "mid";
  return "premium";
}

function parseCutType(sizeChartJson: string): string {
  try {
    const parsed = JSON.parse(sizeChartJson) as { cutType?: string };
    return (parsed.cutType ?? "").toUpperCase();
  } catch {
    return "";
  }
}

export function inferStoreStyleTags(store: OfflineStoreInput): {
  primaryStyleTag: string;
  styleTags: string[];
} {
  if (store.primaryStyleTagOverride) {
    const primary = normalizeStyleTag(store.primaryStyleTagOverride);
    const list = (store.styleTagsOverride ?? [primary]).map(normalizeStyleTag);
    const unique = Array.from(new Set([primary, ...list])).slice(0, 3);
    return { primaryStyleTag: primary, styleTags: unique };
  }

  const tagCounts = new Map<string, number>();
  const bump = (tag: string, weight: number) => {
    const normalized = normalizeStyleTag(tag);
    tagCounts.set(normalized, (tagCounts.get(normalized) ?? 0) + weight);
  };

  const bioLower = store.bio.toLowerCase();
  const nameLower = store.storeName.toLowerCase();
  const storeText = `${nameLower} ${bioLower}`;

  if (/ستريت|streetwear|هودي|سكيت|كاجوال جريء/.test(storeText)) {
    bump("streetwear", 2);
  }
  if (/أوفرسايز|oversized|واسع|بوكسي|boxy/.test(storeText)) {
    bump("oversized", 2);
  }
  if (/فورمال|بليزر|كلاسيك|سمارت|مكتب|formal|tailored/.test(storeText)) {
    bump("formal", 2);
  }
  if (/محتشم|عباي|كيمونو|حريمي راقي|modest|abaya/.test(storeText)) {
    bump("modest", 2);
  }
  if (/دينيم|جينز|denim|jeans/.test(storeText)) {
    bump("denim", 2);
  }
  if (/كتان|لينن|linen/.test(storeText)) {
    bump("linen", 2);
  }
  if (/بيزك|أساسي|يومي|قطن مصري|basic|minimal/.test(storeText)) {
    bump("basic", 2);
  }

  for (const prod of store.products) {
    if (!prod.isActive) continue;
    const cat = prod.categorySlug.toLowerCase();
    if (cat === "streetwear") bump("streetwear", 3);
    if (cat === "basics") bump("basic", 2.5);

    const cut = parseCutType(prod.sizeChartJson);
    if (cut === "OVERSIZED") bump("oversized", 2);

    const pText = `${prod.title} ${prod.description}`.toLowerCase();
    if (/هودي|كارغو|street|ستريت/.test(pText)) bump("streetwear", 1.5);
    if (/أوفرسايز|oversized|واسع|بوكسي/.test(pText)) bump("oversized", 1.5);
    if (/كيمونو|عباي|فستان|درابيه|محتشم/.test(pText)) bump("modest", 2.5);
    if (/بليزر|قماش|بدلة|كلاسيك|رسمي|سهرة/.test(pText)) bump("formal", 2);
    if (/جينز|دينيم|denim/.test(pText)) bump("denim", 2.5);
    if (/كتان|linen/.test(pText)) bump("linen", 2.5);
    if (/تيشيرت|سويتر|بيزك|قطن|سادة/.test(pText)) bump("basic", 1.2);
  }

  if (tagCounts.size === 0) {
    return { primaryStyleTag: "basic", styleTags: ["basic"] };
  }

  const ranked = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);

  return {
    primaryStyleTag: ranked[0]!,
    styleTags: ranked.slice(0, 3),
  };
}

function blendRecentAndOlder(
  recentScore: number | null,
  olderScore: number | null,
  config: RankingConfig
): number {
  const { recentWeight, olderWeight, staleDormantBaseline, neutralNoOrdersScore } =
    config.timeDecay;
  if (recentScore !== null && olderScore !== null) {
    return recentWeight * recentScore + olderWeight * olderScore;
  }
  if (recentScore !== null) {
    return recentScore;
  }
  if (olderScore !== null) {
    return (
      recentWeight * (staleDormantBaseline * 100) + olderWeight * olderScore
    );
  }
  return neutralNoOrdersScore;
}

function computeFulfillmentScoreForBucket(
  bucketOrders: OfflineOrderInput[],
  config: RankingConfig
): {
  score: number | null;
  merchantFaultReturnsCount: number;
  ignoredBuyerCodRejectionsCount: number;
} {
  if (bucketOrders.length === 0) {
    return {
      score: null,
      merchantFaultReturnsCount: 0,
      ignoredBuyerCodRejectionsCount: 0,
    };
  }

  // 1. Prep speed score (confirmed/created -> ready/shipped)
  const prepDurationsHours: number[] = [];
  for (const ord of bucketOrders) {
    const startRef = ord.confirmedAt ?? ord.createdAt;
    const endRef = ord.readyAt ?? ord.shippedAt ?? ord.deliveredAt;
    if (endRef && endRef.getTime() >= startRef.getTime()) {
      prepDurationsHours.push((endRef.getTime() - startRef.getTime()) / MS_PER_HOUR);
    }
  }
  let prepScore = 80;
  if (prepDurationsHours.length > 0) {
    const avgPrepHours =
      prepDurationsHours.reduce((a, b) => a + b, 0) / prepDurationsHours.length;
    const { targetPrepHours, maxPrepHours } = config.fulfillment;
    if (avgPrepHours <= targetPrepHours) {
      prepScore = 100;
    } else if (avgPrepHours >= maxPrepHours) {
      prepScore = 20;
    } else {
      const ratio =
        (avgPrepHours - targetPrepHours) / Math.max(1, maxPrepHours - targetPrepHours);
      prepScore = 100 - ratio * 80;
    }
  }

  // 2. Merchant-side cancellation rate (exclude buyer COD rejections!)
  let merchantCancellations = 0;
  let totalFulfillableOrders = 0;
  let ignoredCodRejections = 0;
  for (const ord of bucketOrders) {
    if (ord.vendorOrderStatus === "CANCELLED") {
      if (isBuyerUnjustifiedCancel(ord)) {
        ignoredCodRejections++;
      } else {
        merchantCancellations++;
        totalFulfillableOrders++;
      }
    } else if (ord.vendorOrderStatus !== "PENDING_CONFIRMATION") {
      totalFulfillableOrders++;
    }
  }
  const merchantCancelRate =
    totalFulfillableOrders > 0
      ? merchantCancellations / totalFulfillableOrders
      : 0;
  const lowCancelScore = clamp((1 - merchantCancelRate * 2.5) * 100, 0, 100);

  // 3. Merchant-fault return rate (exclude unjustified buyer COD rejections!)
  let deliveredOrReturnedCount = 0;
  let merchantFaultReturns = 0;
  for (const ord of bucketOrders) {
    if (
      ord.vendorOrderStatus === "DELIVERED" ||
      ord.vendorOrderStatus === "RETURNED"
    ) {
      deliveredOrReturnedCount++;
    }
    for (const ret of ord.returnRequests) {
      if (ret.status === "REJECTED") {
        // Check if reason explicitly indicates buyer unjustified COD rejection
        const cls = classifyReturnReason(ret.reasonCode, ret.reason, config);
        if (cls === "BUYER_UNJUSTIFIED") {
          ignoredCodRejections++;
        }
        continue;
      }
      const cls = classifyReturnReason(ret.reasonCode, ret.reason, config);
      if (cls === "BUYER_UNJUSTIFIED") {
        ignoredCodRejections++;
      } else if (cls === "MERCHANT_FAULT") {
        merchantFaultReturns++;
      }
    }
  }
  const denomReturns = Math.max(1, deliveredOrReturnedCount);
  const merchantReturnRate =
    deliveredOrReturnedCount > 0 ? merchantFaultReturns / denomReturns : 0;
  const lowReturnScore = clamp((1 - merchantReturnRate * 3) * 100, 0, 100);

  const { prepSpeedWeight, lowCancellationWeight, lowMerchantReturnWeight } =
    config.fulfillment;
  const score =
    prepScore * prepSpeedWeight +
    lowCancelScore * lowCancellationWeight +
    lowReturnScore * lowMerchantReturnWeight;

  return {
    score: clamp(score, 0, 100),
    merchantFaultReturnsCount: merchantFaultReturns,
    ignoredBuyerCodRejectionsCount: ignoredCodRejections,
  };
}

function getEligibleReviewsForStore(
  store: OfflineStoreInput,
  config: RankingConfig
): {
  deduplicatedReviews: OfflineProductInput["reviews"];
  rawVerifiedCount: number;
} {
  // Strictly only reviews from customers who have a Delivered & Paid order with this store
  const verifiedCustomers = new Set<string>();
  for (const ord of store.orders) {
    if (isDeliveredAndPaidOrder(ord)) {
      verifiedCustomers.add(ord.customerId);
    }
  }

  const verifiedReviews = store.products
    .flatMap((p) => p.reviews)
    .filter((r) => verifiedCustomers.has(r.customerId));

  const deduplicated = capPositiveSignalsByWindow(
    verifiedReviews,
    config.antiGaming.customerWindowDays,
    config.antiGaming.maxPositiveSignalsPerWindow
  );

  return {
    deduplicatedReviews: deduplicated,
    rawVerifiedCount: verifiedReviews.length,
  };
}

export function computeMarketplaceGlobalRating(
  stores: OfflineStoreInput[],
  config: RankingConfig = RANKING_CONFIG
): number {
  let sum = 0;
  let count = 0;
  for (const s of stores) {
    const { deduplicatedReviews } = getEligibleReviewsForStore(s, config);
    for (const r of deduplicatedReviews) {
      sum += clamp(r.rating, config.bayesian.minRating, config.bayesian.maxRating);
      count++;
    }
  }
  return count > 0 ? sum / count : config.bayesian.defaultGlobalAverageC;
}

export function scoreSingleStore(
  store: OfflineStoreInput,
  options: {
    now?: Date;
    globalAverageRating?: number;
    config?: RankingConfig;
  } = {}
): OfflineStoreScoreOutput {
  const config = options.config ?? RANKING_CONFIG;
  const now = options.now ?? new Date();
  const recentCutoffMs =
    now.getTime() - config.timeDecay.recentWindowDays * MS_PER_DAY;
  const globalAvgC =
    options.globalAverageRating ?? config.bayesian.defaultGlobalAverageC;

  // --- Orders segmentation & Anti-Gaming 7-day cap ---
  const deliveredPaidOrders = store.orders.filter(isDeliveredAndPaidOrder);
  const deduplicatedDeliveredPaid = capPositiveSignalsByWindow(
    deliveredPaidOrders,
    config.antiGaming.customerWindowDays,
    config.antiGaming.maxPositiveSignalsPerWindow
  );
  const completedOrdersLifetime = deduplicatedDeliveredPaid.length;
  const completedOrders30d = deduplicatedDeliveredPaid.filter(
    (o) => o.createdAt.getTime() >= recentCutoffMs
  ).length;

  // --- 1. Fulfillment & Reliability (30%) with 30-day Time Decay ---
  const recentOrders = store.orders.filter(
    (o) => o.createdAt.getTime() >= recentCutoffMs
  );
  const olderOrders = store.orders.filter(
    (o) => o.createdAt.getTime() < recentCutoffMs
  );
  const recentFulfillment = computeFulfillmentScoreForBucket(recentOrders, config);
  const olderFulfillment = computeFulfillmentScoreForBucket(olderOrders, config);
  const fulfillmentScore = blendRecentAndOlder(
    recentFulfillment.score,
    olderFulfillment.score,
    config
  );

  // --- 2. Actual Conversion Rate (25%) with 30-day Time Decay ---
  const viewsRecent = store.metricEvents.filter(
    (m) =>
      (m.eventType === "STORE_VIEW" || m.eventType === "IMPRESSION") &&
      m.createdAt.getTime() >= recentCutoffMs
  ).length;
  const viewsOlder = store.metricEvents.filter(
    (m) =>
      (m.eventType === "STORE_VIEW" || m.eventType === "IMPRESSION") &&
      m.createdAt.getTime() < recentCutoffMs
  ).length;
  const atcRecent = store.metricEvents.filter(
    (m) =>
      m.eventType === "ADD_TO_CART" && m.createdAt.getTime() >= recentCutoffMs
  ).length;
  const atcOlder = store.metricEvents.filter(
    (m) =>
      m.eventType === "ADD_TO_CART" && m.createdAt.getTime() < recentCutoffMs
  ).length;
  const impressions30d = store.metricEvents.filter(
    (m) => m.eventType === "IMPRESSION" && m.createdAt.getTime() >= recentCutoffMs
  ).length;

  const ordersRecent = deduplicatedDeliveredPaid.filter(
    (o) => o.createdAt.getTime() >= recentCutoffMs
  ).length;
  const ordersOlder = deduplicatedDeliveredPaid.filter(
    (o) => o.createdAt.getTime() < recentCutoffMs
  ).length;

  const calcConversionBucket = (
    ordersCount: number,
    atcCount: number,
    viewsCount: number
  ): number | null => {
    if (viewsCount === 0 && ordersCount === 0 && atcCount === 0) return null;
    const denom = Math.max(viewsCount, ordersCount * 4, 1);
    const numerator =
      ordersCount * config.conversion.orderWeight +
      atcCount * config.conversion.addToCartWeight;
    const rate = numerator / denom;
    return clamp(
      (rate / config.conversion.targetEffectiveConversionRate) * 100,
      0,
      100
    );
  };

  const recentConv = calcConversionBucket(ordersRecent, atcRecent, viewsRecent);
  const olderConv = calcConversionBucket(ordersOlder, atcOlder, viewsOlder);
  const conversionScore =
    recentConv !== null || olderConv !== null
      ? blendRecentAndOlder(recentConv, olderConv, config)
      : 50;

  const ctr30d =
    impressions30d > 0
      ? round4((ordersRecent + atcRecent * 0.5) / impressions30d)
      : 0;

  // --- 3. Ratings via Bayesian Average (20%) ---
  const { deduplicatedReviews, rawVerifiedCount } = getEligibleReviewsForStore(
    store,
    config
  );
  const verifiedReviewCount = deduplicatedReviews.length;
  const rawStoreAvgR =
    verifiedReviewCount > 0
      ? deduplicatedReviews.reduce((s, r) => s + r.rating, 0) /
        verifiedReviewCount
      : globalAvgC;
  const bayesianRating = computeBayesianAverage(
    verifiedReviewCount,
    rawStoreAvgR,
    globalAvgC,
    config.bayesian.confidenceThresholdM
  );
  const bayesianScore = clamp(
    ((bayesianRating - config.bayesian.minRating) /
      Math.max(1, config.bayesian.maxRating - config.bayesian.minRating)) *
      100,
    0,
    100
  );

  // --- 4. Activity & Stock Health (15%) + Size Map + Price Tier + Gender Mix ---
  const activeProducts = store.products.filter((p) => p.isActive);
  let inStockProductsCount = 0;
  let activeInStockVariants = 0;
  let totalActiveVariants = 0;
  let recentActiveProducts = 0;
  const recentProdCutoff =
    now.getTime() - config.activityStock.recentProductWindowDays * MS_PER_DAY;
  const inStockPrices: number[] = [];
  const allActivePrices: number[] = [];
  const genderMix: VendorGenderMix = { MEN: 0, WOMEN: 0, UNISEX: 0 };

  const availableSizes: Record<string, SizeAvailabilityEntry> = {};
  for (const size of ALL_SIZES) {
    availableSizes[size] = {
      inStockProducts: 0,
      totalProducts: 0,
      inStockRatio: 0,
      totalUnits: 0,
    };
  }

  for (const prod of activeProducts) {
    allActivePrices.push(prod.basePrice);
    if (prod.createdAt.getTime() >= recentProdCutoff) {
      recentActiveProducts++;
    }
    const productHasStock = prod.variants.some((v) => v.stockQuantity > 0);
    if (productHasStock) {
      inStockProductsCount++;
      inStockPrices.push(prod.basePrice);
      genderMix[normalizeProductGender(prod.gender)]++;
    }

    const sizeInStockMap = new Map<ProductSize, { units: number; offered: boolean }>();
    for (const v of prod.variants) {
      totalActiveVariants++;
      if (v.stockQuantity > 0) activeInStockVariants++;
      const prev = sizeInStockMap.get(v.size) ?? { units: 0, offered: true };
      prev.units += Math.max(0, v.stockQuantity);
      sizeInStockMap.set(v.size, prev);
    }

    for (const [size, stats] of sizeInStockMap.entries()) {
      const entry = availableSizes[size]!;
      entry.totalProducts++;
      entry.totalUnits += stats.units;
      if (stats.units > 0) entry.inStockProducts++;
    }
  }

  for (const size of ALL_SIZES) {
    const entry = availableSizes[size]!;
    entry.inStockRatio =
      entry.totalProducts > 0
        ? round2(entry.inStockProducts / entry.totalProducts)
        : 0;
  }

  const productRecencyScore =
    activeProducts.length > 0
      ? clamp((recentActiveProducts / activeProducts.length) * 100 + 25, 0, 100)
      : 0;
  const variantHealthRatio =
    totalActiveVariants > 0 ? activeInStockVariants / totalActiveVariants : 0;
  const productHealthRatio =
    activeProducts.length > 0 ? inStockProductsCount / activeProducts.length : 0;
  const stockHealthScore = clamp(
    (variantHealthRatio * 0.65 + productHealthRatio * 0.35) * 100,
    0,
    100
  );

  const activityStockScore =
    productRecencyScore * config.activityStock.productRecencyWeight +
    stockHealthScore * config.activityStock.stockHealthWeight;

  // --- 5. Cold-Start Boost (10%) ---
  const storeAgeDays = Math.max(
    0,
    (now.getTime() - store.createdAt.getTime()) / MS_PER_DAY
  );
  const isColdStart =
    storeAgeDays <= config.coldStart.newStoreMaxAgeDays ||
    completedOrdersLifetime < config.coldStart.minCompletedOrdersThreshold;
  const coldStartScore = isColdStart ? 100 : 0;

  // --- Weighted Base Score (0..100) ---
  const weights = config.baseScoreWeights;
  const baseScore = round2(
    clamp(
      fulfillmentScore * weights.fulfillmentReliability +
        conversionScore * weights.conversionRate +
        bayesianScore * weights.bayesianRating +
        activityStockScore * weights.activityStockHealth +
        coldStartScore * weights.coldStartBoost,
      0,
      100
    )
  );

  // --- Circuit Breakers (`penaltyFactor`) ---
  let penaltyFactor = 1.0;
  const penaltyReasons: string[] = [];
  let latestViolationAt: Date | null = null;

  const recentWindowForPenaltyMs = now.getTime() - config.timeDecay.recentWindowDays * MS_PER_DAY;
  const penaltyScopeOrders = store.orders.filter(
    (o) => o.createdAt.getTime() >= recentWindowForPenaltyMs
  );
  const ordersForCircuitBreaker =
    penaltyScopeOrders.length > 0 ? penaltyScopeOrders : store.orders;

  let confirmedUniverse = 0;
  let postConfCancelled = 0;
  let deliveredUniverse = 0;
  let recentMerchantFaultReturns = 0;

  for (const ord of ordersForCircuitBreaker) {
    if (ord.cancelledAfterConfirm && !isBuyerUnjustifiedCancel(ord)) {
      confirmedUniverse++;
      postConfCancelled++;
      if (!latestViolationAt || ord.createdAt > latestViolationAt) {
        latestViolationAt = ord.createdAt;
      }
    } else if (
      ord.vendorOrderStatus !== "PENDING_CONFIRMATION" &&
      ord.vendorOrderStatus !== "CANCELLED"
    ) {
      confirmedUniverse++;
    }

    if (
      ord.vendorOrderStatus === "DELIVERED" ||
      ord.vendorOrderStatus === "RETURNED"
    ) {
      deliveredUniverse++;
    }
    for (const ret of ord.returnRequests) {
      if (
        ret.status !== "REJECTED" &&
        classifyReturnReason(ret.reasonCode, ret.reason, config) ===
          "MERCHANT_FAULT"
      ) {
        recentMerchantFaultReturns++;
        if (!latestViolationAt || ret.createdAt > latestViolationAt) {
          latestViolationAt = ret.createdAt;
        }
      }
    }
  }

  const penaltyWindowValid =
    latestViolationAt === null ||
    now.getTime() - latestViolationAt.getTime() <=
      config.circuitBreakers.penaltyDurationDays * MS_PER_DAY;

  if (
    penaltyWindowValid &&
    confirmedUniverse > 0 &&
    postConfCancelled >= config.circuitBreakers.postConfirmationMinCancelledCount &&
    postConfCancelled / confirmedUniverse >=
      config.circuitBreakers.postConfirmationCancelThreshold
  ) {
    penaltyFactor *= config.circuitBreakers.postConfirmationPenaltyMultiplier;
    penaltyReasons.push("POST_CONFIRMATION_CANCELLATION");
  }

  if (
    penaltyWindowValid &&
    deliveredUniverse >= config.circuitBreakers.merchantReturnMinOrders
  ) {
    const returnRate = recentMerchantFaultReturns / deliveredUniverse;
    if (returnRate >= config.circuitBreakers.merchantReturnSevereThreshold) {
      penaltyFactor *= config.circuitBreakers.merchantReturnSevereMultiplier;
      penaltyReasons.push("SEVERE_MERCHANT_FAULT_RETURNS");
    } else if (
      returnRate >= config.circuitBreakers.merchantReturnWarningThreshold
    ) {
      penaltyFactor *= config.circuitBreakers.merchantReturnWarningMultiplier;
      penaltyReasons.push("HIGH_MERCHANT_FAULT_RETURNS");
    }
  }

  penaltyFactor =
    penaltyReasons.length > 0
      ? Math.max(config.circuitBreakers.minPenaltyFactor, round2(penaltyFactor))
      : 1.0;

  const penaltyExpiresAt =
    penaltyReasons.length > 0 && latestViolationAt
      ? new Date(
          latestViolationAt.getTime() +
            config.circuitBreakers.penaltyDurationDays * MS_PER_DAY
        )
      : null;

  const effectiveBaseScore = round2(baseScore * penaltyFactor);

  const priceCandidates = inStockPrices.length > 0 ? inStockPrices : allActivePrices;
  const medianPrice = round2(computeMedian(priceCandidates));
  const priceTier = determinePriceTier(medianPrice, config);
  const { primaryStyleTag, styleTags } = inferStoreStyleTags(store);

  return {
    vendorId: store.id,
    baseScore,
    penaltyFactor,
    effectiveBaseScore,
    bayesianRating: round4(bayesianRating),
    verifiedReviewCount,
    completedOrders30d,
    completedOrdersLifetime,
    inStockCount: inStockProductsCount,
    activeInStockVariants,
    medianPrice,
    priceTier,
    primaryStyleTag,
    styleTags,
    availableSizes,
    genderMix,
    impressions30d,
    addToCart30d: atcRecent,
    ctr30d,
    penaltyExpiresAt,
    penaltyReason: penaltyReasons.length > 0 ? penaltyReasons.join("+") : null,
    breakdown: {
      fulfillmentScore: round2(fulfillmentScore),
      conversionScore: round2(conversionScore),
      bayesianScore: round2(bayesianScore),
      activityStockScore: round2(activityStockScore),
      coldStartScore: round2(coldStartScore),
      merchantFaultReturnsCount:
        recentFulfillment.merchantFaultReturnsCount +
        olderFulfillment.merchantFaultReturnsCount,
      ignoredBuyerCodRejectionsCount:
        recentFulfillment.ignoredBuyerCodRejectionsCount +
        olderFulfillment.ignoredBuyerCodRejectionsCount,
      postConfirmationStockCancellations: postConfCancelled,
      rawVerifiedReviewsCount: rawVerifiedCount,
      deduplicatedVerifiedReviewsCount: verifiedReviewCount,
    },
  };
}

/**
 * Loads all active/approved stores from SQLite/Prisma, calculates Layer 1
 * offline base scores + penalties + metadata caches, and persists idempotently.
 */
export async function computeAndPersistAllStoreRankings(
  prisma: PrismaClient,
  config: RankingConfig = RANKING_CONFIG,
  now: Date = new Date()
): Promise<OfflineStoreScoreOutput[]> {
  const vendors = await prisma.vendor.findMany({
    where: { status: "APPROVED" },
    include: {
      products: {
        include: {
          category: { select: { slug: true } },
          variants: {
            select: { size: true, stockQuantity: true, priceOverride: true },
          },
          reviews: {
            select: {
              id: true,
              customerId: true,
              rating: true,
              createdAt: true,
            },
          },
        },
      },
      vendorOrders: {
        include: {
          order: {
            select: {
              customerId: true,
              status: true,
              paymentStatus: true,
              confirmedAt: true,
              createdAt: true,
            },
          },
          returnRequests: {
            select: {
              id: true,
              reason: true,
              reasonCode: true,
              status: true,
              createdAt: true,
            },
          },
        },
      },
      metricEvents: {
        select: {
          eventType: true,
          createdAt: true,
        },
      },
    },
  });

  const storeInputs: OfflineStoreInput[] = vendors.map((v) => ({
    id: v.id,
    slug: v.slug,
    storeName: v.storeName,
    bio: v.bio,
    createdAt: v.createdAt,
    products: v.products.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      categorySlug: p.category.slug,
      gender: normalizeProductGender(p.gender),
      basePrice: p.basePrice,
      sizeChartJson: p.sizeChartJson,
      isActive: p.isActive,
      createdAt: p.createdAt,
      variants: p.variants,
      reviews: p.reviews,
    })),
    orders: v.vendorOrders.map((vo) => ({
      id: vo.id,
      customerId: vo.order.customerId,
      vendorOrderStatus: vo.status,
      parentOrderStatus: vo.order.status,
      paymentStatus: vo.order.paymentStatus,
      createdAt: vo.order.createdAt,
      confirmedAt: vo.order.confirmedAt,
      readyAt: vo.readyAt,
      shippedAt: vo.shippedAt,
      deliveredAt: vo.deliveredAt,
      cancelReason: vo.cancelReason,
      cancelledByUserRole: vo.cancelledByUserRole,
      cancelledAfterConfirm: vo.cancelledAfterConfirm,
      returnRequests: vo.returnRequests,
    })),
    metricEvents: v.metricEvents,
  }));

  const globalAverageRating = computeMarketplaceGlobalRating(storeInputs, config);
  const results = storeInputs.map((store) =>
    scoreSingleStore(store, {
      now,
      globalAverageRating,
      config,
    })
  );

  await prisma.$transaction(
    results.map((res) =>
      prisma.vendor.update({
        where: { id: res.vendorId },
        data: {
          baseScore: res.baseScore,
          penaltyFactor: res.penaltyFactor,
          effectiveBaseScore: res.effectiveBaseScore,
          bayesianRating: res.bayesianRating,
          verifiedReviewCount: res.verifiedReviewCount,
          completedOrders30d: res.completedOrders30d,
          inStockCount: res.inStockCount,
          activeInStockVariants: res.activeInStockVariants,
          medianPrice: res.medianPrice,
          priceTier: res.priceTier,
          primaryStyleTag: res.primaryStyleTag,
          styleTagsJson: JSON.stringify(res.styleTags),
          availableSizesJson: JSON.stringify(res.availableSizes),
          genderMixJson: JSON.stringify(res.genderMix),
          impressions30d: res.impressions30d,
          addToCart30d: res.addToCart30d,
          ctr30d: res.ctr30d,
          penaltyExpiresAt: res.penaltyExpiresAt,
          penaltyReason: res.penaltyReason,
          rankingUpdatedAt: now,
        },
      })
    )
  );

  return results;
}
