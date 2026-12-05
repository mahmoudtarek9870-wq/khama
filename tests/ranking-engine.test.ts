import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, CourierName, ProductSize } from "@prisma/client";
import {
  RANKING_CONFIG,
  STYLE_TAG_LABELS_AR,
  STYLE_TAG_LABELS_EN,
  inferPriceTierFromPrice,
  inferStyleTagsFromText,
} from "../src/lib/ranking/ranking_config";
import {
  expandBilingualSearchQuery,
  getPriceTierLabel,
  getStoreSortLabel,
  getStyleTagLabel,
  localizedField,
} from "../src/lib/i18n";
import { queryCatalogProducts } from "../src/lib/catalog";
import { calculateSmartFit, getCutTypeLabel } from "../src/lib/fit-finder";
import {
  vendorProductCreateSchema,
  vendorSettingsSchema,
} from "../src/lib/validations";
import { prioritizeByGender } from "../src/lib/gender";
import {
  classifyReturnReason,
  computeBayesianAverage,
  computeAndPersistAllStoreRankings,
  scoreSingleStore,
  type OfflineOrderInput,
  type OfflineStoreInput,
} from "../src/lib/ranking/OfflineRankingService";
import {
  OnlineRerankerService,
  mergeSponsoredSlots,
  type OnlineStoreCandidate,
} from "../src/lib/ranking/OnlineRerankerService";
import {
  VisitorAffinityTracker,
  decayAndPruneAffinityProfile,
  parseAffinityPayload,
  serializeAffinityPayload,
} from "../src/lib/ranking/VisitorAffinityTracker";
import { queryRankedStoresFromDb } from "../src/lib/ranking/StoreRankingService";

const NOW = new Date("2026-12-05T12:00:00.000Z");
const DAY_MS = 86_400_000;

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

function makeOrder(
  id: string,
  overrides: Partial<OfflineOrderInput> = {}
): OfflineOrderInput {
  const createdAt = overrides.createdAt ?? daysAgo(3);
  return {
    id,
    customerId: `cust-${id}`,
    vendorOrderStatus: "DELIVERED",
    parentOrderStatus: "COMPLETED",
    paymentStatus: "PAID",
    createdAt,
    confirmedAt: new Date(createdAt.getTime() + 3_600_000),
    readyAt: new Date(createdAt.getTime() + 10 * 3_600_000),
    shippedAt: new Date(createdAt.getTime() + 16 * 3_600_000),
    deliveredAt: new Date(createdAt.getTime() + 36 * 3_600_000),
    cancelReason: null,
    cancelledByUserRole: null,
    cancelledAfterConfirm: false,
    returnRequests: [],
    ...overrides,
  };
}

function makeOfflineStore(
  id: string,
  overrides: Partial<OfflineStoreInput> = {}
): OfflineStoreInput {
  return {
    id,
    slug: id,
    storeName: `متجر ${id}`,
    bio: "متجر ملابس مصرية عصرية",
    createdAt: daysAgo(60),
    products: [
      {
        id: `${id}-p1`,
        title: "هودي أوفرسايز ثقيل",
        description: "قطن مصري 420 جرام",
        categorySlug: "streetwear",
        basePrice: 1100,
        sizeChartJson: JSON.stringify({ cutType: "OVERSIZED" }),
        isActive: true,
        createdAt: daysAgo(10),
        variants: [
          { size: "M", stockQuantity: 10, priceOverride: null },
          { size: "L", stockQuantity: 10, priceOverride: null },
          { size: "XL", stockQuantity: 10, priceOverride: null },
        ],
        reviews: [],
      },
    ],
    orders: [],
    metricEvents: [],
    ...overrides,
  };
}

function makeCandidate(
  id: string,
  overrides: Partial<OnlineStoreCandidate> = {}
): OnlineStoreCandidate {
  return {
    id,
    storeName: `Store ${id}`,
    slug: id,
    logoUrl: `/logo-${id}.png`,
    coverUrl: `/cover-${id}.png`,
    bio: "Brand bio",
    returnPolicy: "14 days",
    freeShippingThreshold: 1200,
    isVerified: true,
    governorate: "Cairo",
    preferredCourier: CourierName.BOSTA,
    createdAt: daysAgo(45),
    baseScore: 75,
    penaltyFactor: 1.0,
    effectiveBaseScore: 75,
    bayesianRating: 4.5,
    verifiedReviewCount: 12,
    completedOrders30d: 10,
    inStockCount: 6,
    activeInStockVariants: 18,
    medianPrice: 1000,
    priceTier: "mid",
    primaryStyleTag: "basic",
    styleTags: ["basic"],
    availableSizes: {
      M: { inStockProducts: 5, totalProducts: 6, inStockRatio: 0.83, totalUnits: 30 },
      XL: { inStockProducts: 5, totalProducts: 6, inStockRatio: 0.83, totalUnits: 30 },
    },
    impressions30d: 600,
    addToCart30d: 25,
    ctr30d: 0.05,
    productCount: 6,
    ...overrides,
  };
}

describe("Two-Layer Store Ranking Engine", () => {
  it("computes Bayesian average correctly so 50x4.8 outranks 1x5.0", () => {
    const scoreOneFiveStar = computeBayesianAverage(1, 5.0, 4.5, 10);
    const scoreFiftyHigh = computeBayesianAverage(50, 4.8, 4.5, 10);

    assert.ok(scoreOneFiveStar > 4.5 && scoreOneFiveStar < 4.6);
    assert.equal(scoreFiftyHigh, 4.75);
    assert.ok(scoreFiftyHigh > scoreOneFiveStar);
  });

  it("excludes unjustified buyer COD rejections from penalties while penalizing merchant-fault returns and post-confirm cancellations", () => {
    assert.equal(
      classifyReturnReason("UNJUSTIFIED_COD_REJECTION", "العميل رفض الاستلام"),
      "BUYER_UNJUSTIFIED"
    );
    assert.equal(
      classifyReturnReason(null, "Wrong sizing chart measurement"),
      "MERCHANT_FAULT"
    );
    assert.equal(
      classifyReturnReason("DAMAGED_ITEM", "المنتج تالف عند الفتح"),
      "MERCHANT_FAULT"
    );

    // Store with repeated unjustified buyer COD rejections keeps penaltyFactor === 1.0
    const codRejectedStore = makeOfflineStore("cod-safe", {
      orders: [
        makeOrder("o1", { customerId: "u1" }),
        makeOrder("o2", { customerId: "u2" }),
        makeOrder("o3", {
          customerId: "u3",
          vendorOrderStatus: "CANCELLED",
          paymentStatus: "FAILED",
          cancelReason: "UNJUSTIFIED_COD_REJECTION",
          cancelledByUserRole: "CUSTOMER",
        }),
        makeOrder("o4", {
          customerId: "u4",
          returnRequests: [
            {
              id: "r-cod",
              reason: "رفض الدفع والاستلام عند المندوب بدون سبب",
              reasonCode: "BUYER_COD_REJECTION",
              status: "REJECTED",
              createdAt: daysAgo(2),
            },
          ],
        }),
      ],
    });
    const codScore = scoreSingleStore(codRejectedStore, { now: NOW });
    assert.equal(codScore.penaltyFactor, 1.0);
    assert.equal(codScore.breakdown.merchantFaultReturnsCount, 0);
    assert.ok(codScore.breakdown.ignoredBuyerCodRejectionsCount >= 2);

    // Store with post-confirmation missing-stock cancellations triggers 0.5 penalty
    const fakeStockStore = makeOfflineStore("fake-stock", {
      orders: [
        makeOrder("fs1", { customerId: "u1" }),
        makeOrder("fs2", { customerId: "u2" }),
        makeOrder("fs3", {
          customerId: "u3",
          vendorOrderStatus: "CANCELLED",
          paymentStatus: "FAILED",
          cancelReason: "MERCHANT_OUT_OF_STOCK",
          cancelledByUserRole: "VENDOR",
          cancelledAfterConfirm: true,
          createdAt: daysAgo(1),
        }),
      ],
    });
    const fakeStockScore = scoreSingleStore(fakeStockStore, { now: NOW });
    assert.equal(fakeStockScore.penaltyFactor, 0.5);
    assert.ok(fakeStockScore.penaltyExpiresAt !== null);
    assert.equal(
      fakeStockScore.effectiveBaseScore,
      Math.round((fakeStockScore.baseScore * 0.5 + Number.EPSILON) * 100) / 100
    );

    // Store with high merchant-fault return rate triggers stepped penalty
    const qualityIssueStore = makeOfflineStore("bad-returns", {
      orders: [
        makeOrder("qr1", {
          customerId: "u1",
          returnRequests: [
            {
              id: "ret1",
              reason: "material mismatch and wrong sizing chart",
              reasonCode: "MATERIAL_MISMATCH",
              status: "COMPLETED",
              createdAt: daysAgo(2),
            },
          ],
        }),
        makeOrder("qr2", { customerId: "u2" }),
        makeOrder("qr3", { customerId: "u3" }),
      ],
    });
    const qualityScore = scoreSingleStore(qualityIssueStore, { now: NOW });
    assert.equal(qualityScore.penaltyFactor, 0.5); // 1/3 = 33.3% >= 25% severe threshold
  });

  it("enforces anti-gaming rules: Delivered+Paid only & max 1 signal per customer per 7-day rolling window", () => {
    const store = makeOfflineStore("anti-gaming", {
      products: [
        {
          id: "ag-p1",
          title: "تيشيرت بيزك",
          description: "بيزك يومي",
          categorySlug: "basics",
          basePrice: 500,
          sizeChartJson: JSON.stringify({ cutType: "REGULAR" }),
          isActive: true,
          createdAt: daysAgo(5),
          variants: [{ size: "M", stockQuantity: 12, priceOverride: null }],
          reviews: [
            // Same customer u1 leaves 4 five-star reviews within 3 days -> capped to 1!
            { id: "r1", customerId: "u1", rating: 5, createdAt: daysAgo(6) },
            { id: "r2", customerId: "u1", rating: 5, createdAt: daysAgo(5) },
            { id: "r3", customerId: "u1", rating: 5, createdAt: daysAgo(4) },
            // Review from u2 whose order is PENDING payment (not Delivered+Paid) -> ignored!
            { id: "r4", customerId: "u2", rating: 5, createdAt: daysAgo(2) },
            // Review from u1 12 days later (> 7-day rolling window from r1) -> NOT in 7d window -> accepted!
            // Actually put older r0 at daysAgo(15) + r1 at daysAgo(6) -> gap is 9 days!
            { id: "r0", customerId: "u1", rating: 5, createdAt: daysAgo(15) },
          ],
        },
      ],
      orders: [
        makeOrder("o1", { customerId: "u1", createdAt: daysAgo(16) }),
        makeOrder("o2", { customerId: "u1", createdAt: daysAgo(6) }),
        makeOrder("o3", { customerId: "u1", createdAt: daysAgo(5) }),
        makeOrder("o4", { customerId: "u1", createdAt: daysAgo(4) }),
        // Unpaid order should NOT count at all
        makeOrder("o5", {
          customerId: "u2",
          vendorOrderStatus: "CONFIRMED",
          paymentStatus: "PENDING",
          createdAt: daysAgo(2),
        }),
      ],
    });

    const scored = scoreSingleStore(store, { now: NOW });
    assert.equal(scored.completedOrders30d, 2); // o1 + o2 accepted (>7d gap); o3,o4 capped; o5 unpaid
    assert.equal(scored.verifiedReviewCount, 2); // r0 + r1 accepted; r2,r3 capped; r4 unpaid
  });

  it("drops stock score automatically when sizes sell out & classifies priceTier", () => {
    const healthy = makeOfflineStore("healthy");
    const soldOut = makeOfflineStore("sold-out", {
      products: [
        {
          id: "so-p1",
          title: "جاكيت دينيم",
          description: "دينيم فاخر",
          categorySlug: "men",
          basePrice: 1550,
          sizeChartJson: JSON.stringify({ cutType: "REGULAR" }),
          isActive: true,
          createdAt: daysAgo(10),
          variants: [
            { size: "M", stockQuantity: 0, priceOverride: null },
            { size: "L", stockQuantity: 0, priceOverride: null },
          ],
          reviews: [],
        },
      ],
    });

    const hScore = scoreSingleStore(healthy, { now: NOW });
    const sScore = scoreSingleStore(soldOut, { now: NOW });
    assert.ok(hScore.breakdown.activityStockScore > sScore.breakdown.activityStockScore);
    assert.equal(sScore.inStockCount, 0);
    assert.equal(sScore.priceTier, "premium");
    assert.equal(hScore.priceTier, "mid");
  });

  it("maintains pagination stability across pages with session-seeded deterministic jitter", () => {
    const candidates = Array.from({ length: 12 }, (_, idx) =>
      makeCandidate(`store-${idx + 1}`, {
        effectiveBaseScore: 80 - (idx % 3),
        baseScore: 80 - (idx % 3),
        primaryStyleTag: ["basic", "streetwear", "formal", "linen"][idx % 4]!,
        styleTags: [["basic", "streetwear", "formal", "linen"][idx % 4]!],
      })
    );

    const p1a = OnlineRerankerService.rerank({
      candidates,
      sort: "recommended",
      sessionId: "sess-xyz",
      now: NOW,
      page: 1,
      pageSize: 4,
    });
    const p2 = OnlineRerankerService.rerank({
      candidates,
      sort: "recommended",
      sessionId: "sess-xyz",
      now: NOW,
      page: 2,
      pageSize: 4,
    });
    const p3 = OnlineRerankerService.rerank({
      candidates,
      sort: "recommended",
      sessionId: "sess-xyz",
      now: NOW,
      page: 3,
      pageSize: 4,
    });
    const p1b = OnlineRerankerService.rerank({
      candidates,
      sort: "recommended",
      sessionId: "sess-xyz",
      now: NOW,
      page: 1,
      pageSize: 4,
    });

    assert.deepEqual(
      p1a.items.map((x) => x.store.id),
      p1b.items.map((x) => x.store.id)
    );

    const seen = new Set<string>([
      ...p1a.items.map((x) => x.store.id),
      ...p2.items.map((x) => x.store.id),
      ...p3.items.map((x) => x.store.id),
    ]);
    assert.equal(seen.size, 12);
    for (const item of p1a.items) {
      assert.ok(
        Math.abs(item.rankDebug.jitter) <=
          RANKING_CONFIG.onlineReranking.weights.jitterAmplitude
      );
    }
  });

  it("injects Explore Slots (#3 & #7), enforces max-2-consecutive diversity, and supports Sponsored hook under sort=recommended", () => {
    const candidates: OnlineStoreCandidate[] = [];
    for (let i = 0; i < 10; i++) {
      // First 6 top stores intentionally all have 'streetwear' to stress diversity rule
      const style = i < 6 ? "streetwear" : i % 2 === 0 ? "basic" : "formal";
      candidates.push(
        makeCandidate(`top-${i}`, {
          effectiveBaseScore: 95 - i * 2,
          baseScore: 95 - i * 2,
          impressions30d: 900,
          ctr30d: 0.03,
          primaryStyleTag: style,
          styleTags: [style],
        })
      );
    }
    // Add 2 rising low-impression high-CTR stores with lower base scores (outside top 12)
    for (let j = 0; j < 4; j++) {
      candidates.push(
        makeCandidate(`mid-${j}`, {
          effectiveBaseScore: 70 - j,
          baseScore: 70 - j,
          impressions30d: 800,
          ctr30d: 0.02,
          primaryStyleTag: j % 2 === 0 ? "linen" : "modest",
          styleTags: [j % 2 === 0 ? "linen" : "modest"],
        })
      );
    }
    candidates.push(
      makeCandidate("rising-1", {
        effectiveBaseScore: 62,
        baseScore: 62,
        impressions30d: 120,
        ctr30d: 0.19,
        primaryStyleTag: "linen",
        styleTags: ["linen"],
      }),
      makeCandidate("rising-2", {
        effectiveBaseScore: 60,
        baseScore: 60,
        impressions30d: 140,
        ctr30d: 0.17,
        primaryStyleTag: "modest",
        styleTags: ["modest"],
      })
    );

    const out = OnlineRerankerService.rerank({
      candidates,
      sort: "recommended",
      sessionId: "explore-test",
      now: NOW,
      page: 1,
      pageSize: 16,
      visitorProfile: {
        preferred_size: ProductSize.XL,
        style_weights: { streetwear: 3 },
        price_tier_counts: { budget: 0, mid: 3, premium: 0 },
        updated_at: NOW.getTime(),
      },
      cartContext: {
        governorates: ["Cairo"],
        couriers: [CourierName.BOSTA],
      },
    });

    assert.equal(out.personalizationAndPostProcessingBypassed, false);

    // Check explore slots exist & came from rising stores
    const exploreIds = out.allOrderedItems
      .filter((x) => x.slotType === "explore")
      .map((x) => x.store.id);
    assert.ok(exploreIds.includes("rising-1"));
    assert.ok(exploreIds.includes("rising-2"));
    assert.equal(out.allOrderedItems[2]?.slotType, "explore");
    assert.equal(out.allOrderedItems[6]?.slotType, "explore");

    // Check Diversity invariant: never > 2 consecutive stores with identical primaryStyleTag
    for (let i = 2; i < out.allOrderedItems.length; i++) {
      const a = out.allOrderedItems[i - 2]!.store.primaryStyleTag;
      const b = out.allOrderedItems[i - 1]!.store.primaryStyleTag;
      const c = out.allOrderedItems[i]!.store.primaryStyleTag;
      assert.ok(
        !(a === b && b === c),
        `Found 3 consecutive stores with style "${c}" at index ${i}`
      );
    }

    // Check personalization & cart synergy fields populated
    assert.ok(
      out.allOrderedItems[0]!.rankDebug.personal_boost_breakdown.size_boost > 0
    );
    assert.ok(out.allOrderedItems[0]!.rankDebug.cart_synergy > 0);

    // Check Sponsored Slot Separation hook leaves organic scores intact
    const sponsoredHooked = mergeSponsoredSlots(
      out.allOrderedItems,
      [makeCandidate("sp-1", { baseScore: 55, effectiveBaseScore: 55 })],
      [0, 3],
      "recommended"
    );
    assert.equal(sponsoredHooked[0]!.slotType, "sponsored");
    assert.equal(sponsoredHooked[0]!.store.id, "sp-1");
  });

  it("completely bypasses personalization, jitter, explore, diversity, and 100-cap on ALL manual sorts", () => {
    // Build 105 stores where first 102 are older with high baseScore,
    // and store #105 is brand new (today) with low baseScore, high rating, etc.
    const candidates: OnlineStoreCandidate[] = [];
    for (let i = 0; i < 103; i++) {
      candidates.push(
        makeCandidate(`old-${i}`, {
          effectiveBaseScore: 95 - i * 0.2,
          baseScore: 95 - i * 0.2,
          bayesianRating: i < 4 ? 4.9 : 4.2,
          verifiedReviewCount: i < 4 ? 20 : 5,
          completedOrders30d: i === 20 ? 88 : 5 + (i % 10),
          medianPrice: i === 50 ? 290 : 900 + i,
          inStockCount: i === 60 ? 25 : i === 70 ? 0 : 4,
          primaryStyleTag: i < 4 ? "streetwear" : "basic", // Top 4 top_rated intentionally share streetwear!
          styleTags: [i < 4 ? "streetwear" : "basic"],
          impressions30d: 700,
          ctr30d: 0.04,
          createdAt: daysAgo(30 + i),
        })
      );
    }
    candidates.push(
      makeCandidate("brand-new-low-base", {
        effectiveBaseScore: 25,
        baseScore: 25,
        bayesianRating: 4.1,
        completedOrders30d: 1,
        medianPrice: 250,
        inStockCount: 3,
        createdAt: new Date(NOW.getTime() - 1_000), // Brand new!
      }),
      makeCandidate("out-of-stock-cheap", {
        effectiveBaseScore: 40,
        baseScore: 40,
        medianPrice: 100, // Lowest price, but 0 stock -> MUST sink to bottom on lowest_price!
        inStockCount: 0,
        activeInStockVariants: 0,
        createdAt: daysAgo(20),
      })
    );

    // 1. newest: brand-new store appears #1 despite baseScore=25 and >100 other stores
    const newestOut = OnlineRerankerService.rerank({
      candidates,
      sort: "newest",
      sessionId: "manual-sess",
      now: NOW,
      pageSize: 120,
    });
    assert.equal(newestOut.personalizationAndPostProcessingBypassed, true);
    assert.equal(newestOut.items[0]!.store.id, "brand-new-low-base");
    assert.equal(newestOut.items[0]!.rankDebug.jitter, 0);
    assert.equal(newestOut.items[0]!.rankDebug.cart_synergy, 0);

    // 2. top_rated: strict Bayesian rating DESC & NO Diversity Rule swap on top 4 streetwear stores!
    const topRatedOut = OnlineRerankerService.rerank({
      candidates,
      sort: "top_rated",
      sessionId: "manual-sess",
      now: NOW,
      pageSize: 10,
      visitorProfile: {
        preferred_size: ProductSize.XL,
        style_weights: { formal: 50 },
        price_tier_counts: { budget: 10, mid: 0, premium: 0 },
        updated_at: NOW.getTime(),
      },
    });
    assert.equal(topRatedOut.personalizationAndPostProcessingBypassed, true);
    assert.deepEqual(
      topRatedOut.items.slice(0, 4).map((x) => x.store.primaryStyleTag),
      ["streetwear", "streetwear", "streetwear", "streetwear"]
    );
    assert.ok(topRatedOut.items.every((x) => x.slotType === "organic"));

    // 3. best_selling: completedOrders30d DESC
    const bestSellingOut = OnlineRerankerService.rerank({
      candidates,
      sort: "best_selling",
      pageSize: 5,
    });
    assert.equal(bestSellingOut.items[0]!.store.id, "old-20");

    // 4. lowest_price: ascending price & 0-stock pushed to very bottom
    const lowestPriceOut = OnlineRerankerService.rerank({
      candidates,
      sort: "lowest_price",
      pageSize: 120,
    });
    assert.equal(lowestPriceOut.items[0]!.store.id, "brand-new-low-base"); // price 250, stock 3
    assert.equal(lowestPriceOut.items[1]!.store.id, "old-50"); // price 290, stock 4
    assert.equal(
      lowestPriceOut.items[lowestPriceOut.items.length - 1]!.store.id,
      "out-of-stock-cheap"
    );

    // 5. most_stock: inStockCount DESC
    const mostStockOut = OnlineRerankerService.rerank({
      candidates,
      sort: "most_stock",
      pageSize: 5,
    });
    assert.equal(mostStockOut.items[0]!.store.id, "old-60");
  });

  it("applies half-life decay and entry pruning on VisitorAffinityTracker payloads", () => {
    const rawPayload = serializeAffinityPayload({
      preferred_size: ProductSize.L,
      style_weights: { streetwear: 8, basic: 4 },
      price_tier_counts: { budget: 0, mid: 4, premium: 0 },
      updated_at: NOW.getTime() - 14 * DAY_MS,
    });
    const parsedAfterHalfLife = parseAffinityPayload(rawPayload, NOW.getTime());
    assert.equal(parsedAfterHalfLife.preferred_size, ProductSize.L);
    assert.ok(parsedAfterHalfLife.style_weights.streetwear! <= 4.1);
    assert.ok(parsedAfterHalfLife.style_weights.basic! <= 2.1);

    const decayedPruned = decayAndPruneAffinityProfile(
      {
        preferred_size: ProductSize.M,
        style_weights: Object.fromEntries(
          Array.from({ length: 20 }, (_, i) => [`tag-${i}`, i + 1])
        ),
        price_tier_counts: { budget: 1, mid: 2, premium: 3 },
        updated_at: NOW.getTime(),
      },
      NOW.getTime()
    );
    assert.ok(Object.keys(decayedPruned.style_weights).length <= 16);
    assert.ok(VisitorAffinityTracker.getProfile());
  });

  describe("SQLite / Prisma Integration", () => {
    const prisma = new PrismaClient();

    after(async () => {
      await prisma.$disconnect();
    });

    it("persists offline rankings idempotently and queries recommended vs manual sorts cleanly", async () => {
      const firstRun = await computeAndPersistAllStoreRankings(prisma);
      const secondRun = await computeAndPersistAllStoreRankings(prisma);
      assert.equal(firstRun.length, 20);
      assert.equal(secondRun.length, 20);

      const recOut = await queryRankedStoresFromDb(prisma, {
        sort: "recommended",
        page: 1,
        pageSize: 12,
      });
      assert.equal(recOut.sortMode, "recommended");
      assert.equal(recOut.personalizationAndPostProcessingBypassed, false);
      assert.equal(recOut.totalMatchingCount, 20);
      assert.equal(recOut.items.length, 12);
      assert.ok(recOut.availableStyleTags.length >= 3);

      const newestOut = await queryRankedStoresFromDb(prisma, {
        sort: "newest",
        page: 1,
        pageSize: 20,
      });
      assert.equal(newestOut.personalizationAndPostProcessingBypassed, true);
      assert.equal(newestOut.items[0]!.store.slug, "heliopolis-mode"); // ageDays = 5

      const budgetOut = await queryRankedStoresFromDb(prisma, {
        sort: "lowest_price",
        priceTierFilter: "budget",
        page: 1,
        pageSize: 20,
      });
      assert.ok(budgetOut.items.length > 0);
      assert.ok(budgetOut.items.every((x) => x.store.priceTier === "budget"));
      for (let i = 1; i < budgetOut.items.length; i++) {
        assert.ok(
          budgetOut.items[i]!.store.medianPrice >=
            budgetOut.items[i - 1]!.store.medianPrice
        );
      }

      // Check top_rated Bayesian DESC ordering
      const topRatedDb = await queryRankedStoresFromDb(prisma, {
        sort: "top_rated",
        page: 1,
        pageSize: 20,
      });
      assert.equal(topRatedDb.personalizationAndPostProcessingBypassed, true);
      for (let i = 1; i < topRatedDb.items.length; i++) {
        assert.ok(
          topRatedDb.items[i - 1]!.store.bayesianRating >=
            topRatedDb.items[i]!.store.bayesianRating
        );
      }

      // Check best_selling completedOrders30d DESC ordering
      const bestSellingDb = await queryRankedStoresFromDb(prisma, {
        sort: "best_selling",
        page: 1,
        pageSize: 20,
      });
      assert.equal(bestSellingDb.personalizationAndPostProcessingBypassed, true);
      for (let i = 1; i < bestSellingDb.items.length; i++) {
        assert.ok(
          bestSellingDb.items[i - 1]!.store.completedOrders30d >=
            bestSellingDb.items[i]!.store.completedOrders30d
        );
      }

      // Check most_stock inStockCount DESC ordering
      const mostStockDb = await queryRankedStoresFromDb(prisma, {
        sort: "most_stock",
        page: 1,
        pageSize: 20,
      });
      for (let i = 1; i < mostStockDb.items.length; i++) {
        assert.ok(
          mostStockDb.items[i - 1]!.store.inStockCount >=
            mostStockDb.items[i]!.store.inStockCount
        );
      }

      // Check style + price_tier combined filtering works seamlessly with recommended & manual sorts
      const midOversizedDb = await queryRankedStoresFromDb(prisma, {
        sort: "top_rated",
        styleFilter: "oversized",
        priceTierFilter: "mid",
        page: 1,
        pageSize: 20,
      });
      assert.ok(midOversizedDb.items.length > 0);
      assert.ok(
        midOversizedDb.items.every(
          (x) =>
            x.store.priceTier === "mid" &&
            (x.store.primaryStyleTag === "oversized" ||
              x.store.styleTags.includes("oversized"))
        )
      );

      // Check recommended pagination splits 20 stores across page 1 (12) and page 2 (8) without duplicates
      const page1 = await queryRankedStoresFromDb(prisma, {
        sort: "recommended",
        sessionId: "db-stable-sess",
        page: 1,
        pageSize: 12,
      });
      const page2 = await queryRankedStoresFromDb(prisma, {
        sort: "recommended",
        sessionId: "db-stable-sess",
        page: 2,
        pageSize: 12,
      });
      assert.equal(page1.items.length, 12);
      assert.equal(page2.items.length, 8);
      assert.equal(page1.totalPages, 2);
      const allIds = new Set([
        ...page1.items.map((x) => x.store.id),
        ...page2.items.map((x) => x.store.id),
      ]);
      assert.equal(allIds.size, 20);
    });
  });

  it("tracks realistic browser interactions (store view, product click, add to cart, smart fit size) cleanly", () => {
    const storeMap = new Map<string, string>();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => storeMap.set(k, v),
        removeItem: (k: string) => storeMap.delete(k),
      },
    };
    try {
      VisitorAffinityTracker.clear();
      VisitorAffinityTracker.recordStoreView(["linen"], "premium");
      VisitorAffinityTracker.recordProductClick(
        inferStyleTagsFromText("هودي أوفرسايز", "streetwear"),
        inferPriceTierFromPrice(1100)
      );
      VisitorAffinityTracker.recordPreferredSize(ProductSize.XL);
      VisitorAffinityTracker.recordAddToCart(["streetwear", "oversized"], "mid", ProductSize.XL);

      const headerJson = VisitorAffinityTracker.getSerializedHeaderValue();
      const parsed = parseAffinityPayload(headerJson);
      assert.equal(parsed.preferred_size, ProductSize.XL);
      assert.ok((parsed.style_weights.streetwear ?? 0) >= 6);
      assert.ok((parsed.style_weights.oversized ?? 0) >= 6);
      assert.ok(parsed.price_tier_counts.mid > 0);
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("enforces strict single-language labels, graceful English fallback, and bilingual search synonyms", async () => {
    for (const label of Object.values(STYLE_TAG_LABELS_AR)) {
      assert.ok(!label.includes("/"), `Arabic label must not be mixed: ${label}`);
    }
    for (const label of Object.values(STYLE_TAG_LABELS_EN)) {
      assert.ok(!label.includes("/"), `English label must not be mixed: ${label}`);
    }

    assert.equal(getStyleTagLabel("oversized", "ar"), "أوفرسايز");
    assert.equal(getStyleTagLabel("oversized", "en"), "Oversized");
    assert.equal(getPriceTierLabel("budget", "ar"), "اقتصادي");
    assert.equal(getPriceTierLabel("budget", "en"), "Budget");
    assert.equal(getStoreSortLabel("recommended", "ar"), "المقترح لك");
    assert.equal(getStoreSortLabel("recommended", "en"), "Recommended for You");

    assert.equal(localizedField("en", "منتج محلي", "Local Product"), "Local Product");
    assert.equal(localizedField("en", "منتج محلي", ""), "منتج محلي");
    assert.equal(localizedField("en", "منتج محلي", null), "منتج محلي");
    assert.equal(localizedField("ar", "منتج محلي", "Local Product"), "منتج محلي");

    const expandedEn = expandBilingualSearchQuery("oversized");
    assert.ok(expandedEn.terms.includes("أوفرسايز"));
    assert.ok(expandedEn.matchedStyleTags.includes("oversized"));

    const expandedAr = expandBilingualSearchQuery("هودي");
    assert.ok(expandedAr.terms.includes("hoodie"));

    const prisma = new PrismaClient();
    try {
      const storeSearchEn = await queryRankedStoresFromDb(prisma, {
        searchQuery: "linen",
        pageSize: 20,
      });
      assert.ok(storeSearchEn.items.length > 0);
      assert.ok(
        storeSearchEn.items.some((s) => s.store.storeNameEn === "Maadi Linen")
      );

      const prodSearchBilingual = await queryCatalogProducts({ q: "oversized" });
      assert.ok(prodSearchBilingual.length > 0);
      assert.ok(
        prodSearchBilingual.every(
          (p) => typeof p.titleEn === "string" || p.title.length > 0
        )
      );

      const prodSearchArabicSynonym = await queryCatalogProducts({ q: "كتان" });
      assert.ok(
        prodSearchArabicSynonym.some((p) =>
          (p.titleEn ?? "").toLowerCase().includes("linen")
        )
      );
    } finally {
      await prisma.$disconnect();
    }
  });

  it("generates dynamic Smart Fit Finder recommendations by locale and accepts optional vendor English fields", () => {
    const profile = {
      heightCm: 174,
      weightKg: 74,
      fitPreference: "REGULAR" as const,
      bodyBuild: "AVERAGE" as const,
    };
    const product = {
      title: "هودي أوفرسايز ثقيل",
      description: "قطن مصري 420 جرام",
      categorySlug: "hoodies",
      sizeChartJson: JSON.stringify({ cutType: "OVERSIZED" }),
      variants: [
        { id: "v1", size: ProductSize.S, colorName: "أسود", colorHex: "#18181B", stockQuantity: 5 },
        { id: "v2", size: ProductSize.M, colorName: "أسود", colorHex: "#18181B", stockQuantity: 0 },
        { id: "v3", size: ProductSize.L, colorName: "أسود", colorHex: "#18181B", stockQuantity: 4 },
      ],
      reviews: [],
    };

    const fitEn = calculateSmartFit(profile, product, "#18181B", "en");
    assert.equal(getCutTypeLabel(fitEn.garmentCut, "en"), "Oversized Cut");
    assert.ok(!getCutTypeLabel(fitEn.garmentCut, "en").includes("("));
    assert.ok(fitEn.reasons.length > 0);
    assert.ok(
      fitEn.reasons.every((r) => !/[\u0600-\u06FF]/.test(r)),
      "English Smart Fit reasons must not contain Arabic text"
    );
    if (fitEn.alternativeSuggestion) {
      assert.ok(
        !/[\u0600-\u06FF]/.test(fitEn.alternativeSuggestion.message),
        "English alternativeSuggestion must not contain Arabic text"
      );
    }

    const fitAr = calculateSmartFit(profile, product, "#18181B", "ar");
    assert.equal(getCutTypeLabel(fitAr.garmentCut, "ar"), "قصّة أوفرسايز");
    assert.ok(!getCutTypeLabel(fitAr.garmentCut, "ar").includes("("));
    assert.ok(fitAr.reasons.some((r) => /[\u0600-\u06FF]/.test(r)));

    const emptyProductParse = vendorProductCreateSchema.safeParse({
      title: "تيشيرت قطن ثقيل",
      titleEn: "",
      categoryId: "cat-1",
      description: "قطن مصري 100% خامة مميزة للصيف",
      descriptionEn: "   ",
      basePrice: 650,
      variants: [
        {
          size: "M",
          colorName: "أسود",
          colorHex: "#18181B",
          sku: "TST-M-1",
          stockQuantity: 10,
        },
      ],
    });
    assert.equal(emptyProductParse.success, true);
    if (emptyProductParse.success) {
      assert.equal(emptyProductParse.data.titleEn, null);
      assert.equal(emptyProductParse.data.descriptionEn, null);
    }

    const emptySettingsParse = vendorSettingsSchema.safeParse({
      bio: "متجر ملابس مصرية معاصرة بجودة عالية",
      returnPolicy: "استبدال أو استرجاع مجاني خلال 14 يوم",
      storeNameEn: "",
      bioEn: null,
    });
    assert.equal(emptySettingsParse.success, true);
    if (emptySettingsParse.success) {
      assert.equal(emptySettingsParse.data.storeNameEn, null);
      assert.equal(emptySettingsParse.data.bioEn, null);
      assert.equal(emptySettingsParse.data.returnPolicyEn, null);
    }
  });

  it("prioritizeByGender places direct MEN/WOMEN items before UNISEX and excludes opposite gender", () => {
    const items = [
      { id: "u1", gender: "UNISEX" },
      { id: "w1", gender: "WOMEN" },
      { id: "m1", gender: "MEN" },
      { id: "u2", gender: "UNISEX" },
      { id: "m2", gender: "MEN" },
    ];

    const menView = prioritizeByGender(items, "MEN");
    assert.deepEqual(
      menView.map((x) => x.id),
      ["m1", "m2", "u1", "u2"]
    );

    const womenView = prioritizeByGender(items, "WOMEN");
    assert.deepEqual(
      womenView.map((x) => x.id),
      ["w1", "u1", "u2"]
    );

    const allNeutral = prioritizeByGender(items, "ALL");
    assert.deepEqual(
      allNeutral.map((x) => x.id),
      ["u1", "w1", "m1", "u2", "m2"]
    );

    const allWithImplicitWomen = prioritizeByGender(items, "ALL", {
      MEN: 1,
      WOMEN: 4,
    });
    assert.deepEqual(
      allWithImplicitWomen.map((x) => x.id),
      ["w1", "u1", "m1", "u2", "m2"]
    );
  });

  it("OnlineRerankerService applies bounded gender_boost when genderPreference is MEN/WOMEN and preserves ALL baseline", () => {
    const menFocused = makeCandidate("men-focused", {
      effectiveBaseScore: 76,
      baseScore: 76,
      primaryStyleTag: "streetwear",
      styleTags: ["streetwear"],
      genderMix: { MEN: 8, WOMEN: 0, UNISEX: 2 },
    });
    const womenFocused = makeCandidate("women-focused", {
      effectiveBaseScore: 78,
      baseScore: 78,
      primaryStyleTag: "formal",
      styleTags: ["formal"],
      genderMix: { MEN: 0, WOMEN: 10, UNISEX: 0 },
    });
    const balancedStore = makeCandidate("balanced-store", {
      effectiveBaseScore: 77,
      baseScore: 77,
      primaryStyleTag: "basic",
      styleTags: ["basic"],
      genderMix: { MEN: 3, WOMEN: 3, UNISEX: 4 },
    });

    const baselineA = OnlineRerankerService.rerank({
      candidates: [menFocused, womenFocused, balancedStore],
      sort: "recommended",
      sessionId: "gender-test-sess",
      now: NOW,
      page: 1,
      pageSize: 10,
    });
    const baselineAll = OnlineRerankerService.rerank({
      candidates: [menFocused, womenFocused, balancedStore],
      sort: "recommended",
      genderPreference: "ALL",
      sessionId: "gender-test-sess",
      now: NOW,
      page: 1,
      pageSize: 10,
    });

    // ALL mode with no implicit gender affinity produces identical scores & zero gender_boost
    assert.deepEqual(
      baselineA.items.map((x) => ({
        id: x.store.id,
        score: x.finalScore,
        gb: x.rankDebug.personal_boost_breakdown.gender_boost ?? 0,
      })),
      baselineAll.items.map((x) => ({
        id: x.store.id,
        score: x.finalScore,
        gb: x.rankDebug.personal_boost_breakdown.gender_boost ?? 0,
      }))
    );
    for (const item of baselineAll.items) {
      assert.equal(item.rankDebug.personal_boost_breakdown.gender_boost ?? 0, 0);
    }

    const menReranked = OnlineRerankerService.rerank({
      candidates: [menFocused, womenFocused, balancedStore],
      sort: "recommended",
      genderPreference: "MEN",
      sessionId: "gender-test-sess",
      now: NOW,
      page: 1,
      pageSize: 10,
    });
    assert.equal(menReranked.items[0]?.store.id, "men-focused");
    const menDebug = menReranked.items.find((x) => x.store.id === "men-focused")!;
    const womenPenaltyDebug = menReranked.items.find(
      (x) => x.store.id === "women-focused"
    )!;
    assert.ok((menDebug.rankDebug.personal_boost_breakdown.gender_boost ?? 0) > 0);
    assert.ok(
      (menDebug.rankDebug.personal_boost_breakdown.gender_boost ?? 0) <=
        RANKING_CONFIG.onlineReranking.weights.genderMatchBoost
    );
    assert.equal(
      womenPenaltyDebug.rankDebug.personal_boost_breakdown.gender_boost,
      RANKING_CONFIG.onlineReranking.weights.genderZeroInventoryPenalty
    );
  });
});
