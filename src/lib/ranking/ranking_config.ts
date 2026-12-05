import type { ProductSize } from "@prisma/client";

export type StoreSortMode =
  | "recommended"
  | "top_rated"
  | "best_selling"
  | "newest"
  | "lowest_price"
  | "most_stock";

export const MANUAL_SORT_MODES: readonly StoreSortMode[] = [
  "top_rated",
  "best_selling",
  "newest",
  "lowest_price",
  "most_stock",
] as const;

export const STORE_SORT_OPTIONS: ReadonlyArray<{
  key: StoreSortMode;
  labelAr: string;
}> = [
  { key: "recommended", labelAr: "المقترح لك" },
  { key: "top_rated", labelAr: "الأعلى تقييماً" },
  { key: "best_selling", labelAr: "الأكثر مبيعاً" },
  { key: "newest", labelAr: "الأحدث انضماماً" },
  { key: "lowest_price", labelAr: "الأقل سعراً" },
  { key: "most_stock", labelAr: "الأكثر توفراً" },
];

export type StorePriceTier = "budget" | "mid" | "premium";

export const PRICE_TIER_LABELS_AR: Record<StorePriceTier, string> = {
  budget: "اقتصادي",
  mid: "متوسط",
  premium: "بريميوم",
};

export type NormalizedStyleTag =
  | "streetwear"
  | "basic"
  | "oversized"
  | "formal"
  | "modest"
  | "denim"
  | "linen";

export const STYLE_TAG_LABELS_AR: Record<NormalizedStyleTag, string> = {
  streetwear: "ستريت وير",
  basic: "بيزك",
  oversized: "أوفرسايز",
  formal: "فورمال",
  modest: "محتشم",
  denim: "دينيم",
  linen: "كتان",
};

export const STYLE_TAG_LABELS_EN: Record<NormalizedStyleTag, string> = {
  streetwear: "Streetwear",
  basic: "Basic",
  oversized: "Oversized",
  formal: "Formal",
  modest: "Modest",
  denim: "Denim",
  linen: "Linen",
};

export interface RankingConfig {
  timeDecay: {
    recentWindowDays: number;
    recentWeight: number;
    olderWeight: number;
    staleDormantBaseline: number;
    neutralNoOrdersScore: number;
  };
  baseScoreWeights: {
    fulfillmentReliability: number;
    conversionRate: number;
    bayesianRating: number;
    activityStockHealth: number;
    coldStartBoost: number;
  };
  fulfillment: {
    prepSpeedWeight: number;
    lowCancellationWeight: number;
    lowMerchantReturnWeight: number;
    targetPrepHours: number;
    maxPrepHours: number;
  };
  conversion: {
    orderWeight: number;
    addToCartWeight: number;
    targetEffectiveConversionRate: number;
  };
  bayesian: {
    confidenceThresholdM: number;
    defaultGlobalAverageC: number;
    minRating: number;
    maxRating: number;
  };
  activityStock: {
    productRecencyWeight: number;
    stockHealthWeight: number;
    recentProductWindowDays: number;
    healthyStockMinRatio: number;
  };
  coldStart: {
    newStoreMaxAgeDays: number;
    minCompletedOrdersThreshold: number;
  };
  circuitBreakers: {
    postConfirmationCancelThreshold: number;
    postConfirmationMinCancelledCount: number;
    postConfirmationPenaltyMultiplier: number;
    penaltyDurationDays: number;
    merchantReturnWarningThreshold: number;
    merchantReturnSevereThreshold: number;
    merchantReturnWarningMultiplier: number;
    merchantReturnSevereMultiplier: number;
    merchantReturnMinOrders: number;
    minPenaltyFactor: number;
  };
  antiGaming: {
    customerWindowDays: number;
    maxPositiveSignalsPerWindow: number;
  };
  priceTiers: {
    budgetMaxMedianEgp: number;
    midMaxMedianEgp: number;
  };
  onlineReranking: {
    candidateLimit: number;
    pageSize: number;
    weights: {
      sizeMatchBoost: number;
      sizeOutOfStockPenalty: number;
      priceTierMatchBoost: number;
      styleMatchMaxBoost: number;
      cartSynergyGovernorateBoost: number;
      cartSynergyCourierBoost: number;
      genderMatchBoost: number;
      genderZeroInventoryPenalty: number;
      implicitGenderAffinityMaxBoost: number;
      jitterAmplitude: number;
    };
    exploreSlots: {
      pageOneIndices: readonly number[];
      maxImpressionsForRising: number;
      minCtrOrConversionLiftRatio: number;
      requireZeroPenalty: boolean;
    };
    diversity: {
      maxConsecutiveSamePrimaryStyle: number;
    };
    sponsoredSlotsHook: {
      slotIndices: readonly number[];
    };
  };
  tracker: {
    storageKey: string;
    maxEntriesPerDimension: number;
    halfLifeDays: number;
  };
  returnClassification: {
    merchantFaultCodes: readonly string[];
    merchantFaultKeywords: readonly string[];
    buyerUnjustifiedCodes: readonly string[];
    buyerUnjustifiedKeywords: readonly string[];
  };
}

export const RANKING_CONFIG: RankingConfig = {
  timeDecay: {
    recentWindowDays: 30,
    recentWeight: 0.7,
    olderWeight: 0.3,
    staleDormantBaseline: 0.6,
    neutralNoOrdersScore: 70,
  },
  baseScoreWeights: {
    fulfillmentReliability: 0.3,
    conversionRate: 0.25,
    bayesianRating: 0.2,
    activityStockHealth: 0.15,
    coldStartBoost: 0.1,
  },
  fulfillment: {
    prepSpeedWeight: 0.4,
    lowCancellationWeight: 0.35,
    lowMerchantReturnWeight: 0.25,
    targetPrepHours: 18,
    maxPrepHours: 96,
  },
  conversion: {
    orderWeight: 1.0,
    addToCartWeight: 0.2,
    targetEffectiveConversionRate: 0.12,
  },
  bayesian: {
    confidenceThresholdM: 10,
    defaultGlobalAverageC: 4.5,
    minRating: 1,
    maxRating: 5,
  },
  activityStock: {
    productRecencyWeight: 0.35,
    stockHealthWeight: 0.65,
    recentProductWindowDays: 30,
    healthyStockMinRatio: 0.5,
  },
  coldStart: {
    newStoreMaxAgeDays: 14,
    minCompletedOrdersThreshold: 5,
  },
  circuitBreakers: {
    postConfirmationCancelThreshold: 0.1,
    postConfirmationMinCancelledCount: 1,
    postConfirmationPenaltyMultiplier: 0.5,
    penaltyDurationDays: 7,
    merchantReturnWarningThreshold: 0.15,
    merchantReturnSevereThreshold: 0.25,
    merchantReturnWarningMultiplier: 0.7,
    merchantReturnSevereMultiplier: 0.5,
    merchantReturnMinOrders: 2,
    minPenaltyFactor: 0.25,
  },
  antiGaming: {
    customerWindowDays: 7,
    maxPositiveSignalsPerWindow: 1,
  },
  priceTiers: {
    budgetMaxMedianEgp: 800,
    midMaxMedianEgp: 1300,
  },
  onlineReranking: {
    candidateLimit: 100,
    pageSize: 12,
    weights: {
      sizeMatchBoost: 0.18,
      sizeOutOfStockPenalty: -0.14,
      priceTierMatchBoost: 0.1,
      styleMatchMaxBoost: 0.14,
      cartSynergyGovernorateBoost: 0.06,
      cartSynergyCourierBoost: 0.04,
      genderMatchBoost: 0.22,
      genderZeroInventoryPenalty: -0.25,
      implicitGenderAffinityMaxBoost: 0.08,
      jitterAmplitude: 0.05,
    },
    exploreSlots: {
      // Zero-based page 1 positions: card #3 (index 2) & card #7 (index 6)
      pageOneIndices: [2, 6],
      maxImpressionsForRising: 400,
      minCtrOrConversionLiftRatio: 1.0,
      requireZeroPenalty: true,
    },
    diversity: {
      maxConsecutiveSamePrimaryStyle: 2,
    },
    sponsoredSlotsHook: {
      // Zero-based slot #1 (index 0) & slot #4 (index 3) reserved when ads enabled
      slotIndices: [0, 3],
    },
  },
  tracker: {
    storageKey: "mersal_visitor_affinity_v1",
    maxEntriesPerDimension: 16,
    halfLifeDays: 14,
  },
  returnClassification: {
    merchantFaultCodes: [
      "WRONG_SIZING_CHART",
      "DAMAGED_ITEM",
      "MATERIAL_MISMATCH",
      "WRONG_ITEM",
    ],
    merchantFaultKeywords: [
      "wrong sizing",
      "size chart",
      "sizing chart",
      "damaged",
      "defect",
      "material mismatch",
      "مقاس غير",
      "جدول المقاسات",
      "مقاس خطأ",
      "تالف",
      "عيب",
      "مقطوع",
      "خامة",
      "مختلف عن",
      "غير مطابق",
    ],
    buyerUnjustifiedCodes: [
      "UNJUSTIFIED_COD_REJECTION",
      "BUYER_COD_REJECTION",
      "BUYER_CHANGED_MIND",
      "CUSTOMER_UNREACHABLE",
    ],
    buyerUnjustifiedKeywords: [
      "cod rejection",
      "buyer rejected",
      "refused cod",
      "changed mind",
      "رفض الاستلام",
      "رفض الدفع",
      "لم يستلم",
      "تغيير رأي",
      "غير رأيه",
      "عدم الرد",
    ],
  },
};

export const ALL_SIZES: readonly ProductSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
];

export function isManualSortMode(sort: string | undefined | null): sort is StoreSortMode {
  return MANUAL_SORT_MODES.includes(sort as StoreSortMode);
}

export function normalizeSortMode(sort: string | undefined | null): StoreSortMode {
  if (
    sort === "top_rated" ||
    sort === "best_selling" ||
    sort === "newest" ||
    sort === "lowest_price" ||
    sort === "most_stock"
  ) {
    return sort;
  }
  return "recommended";
}

export function normalizeStyleTag(tag: string): string {
  const lower = tag.trim().toLowerCase();
  if (lower.includes("street")) return "streetwear";
  if (lower.includes("oversize") || lower.includes("أوفرسايز") || lower.includes("boxy")) {
    return "oversized";
  }
  if (
    lower.includes("formal") ||
    lower.includes("فورمال") ||
    lower.includes("blazer") ||
    lower.includes("tailored")
  ) {
    return "formal";
  }
  if (
    lower.includes("modest") ||
    lower.includes("abaya") ||
    lower.includes("محتشم") ||
    lower.includes("عباي")
  ) {
    return "modest";
  }
  if (lower.includes("denim") || lower.includes("دينيم") || lower.includes("jeans")) {
    return "denim";
  }
  if (lower.includes("linen") || lower.includes("كتان")) return "linen";
  return "basic";
}

export function getStyleTagLabelAr(tag: string): string {
  const key = normalizeStyleTag(tag) as NormalizedStyleTag;
  return STYLE_TAG_LABELS_AR[key] ?? tag;
}

export function inferPriceTierFromPrice(
  price: number,
  config: RankingConfig = RANKING_CONFIG
): StorePriceTier {
  if (price <= 0) return "mid";
  if (price <= config.priceTiers.budgetMaxMedianEgp) return "budget";
  if (price <= config.priceTiers.midMaxMedianEgp) return "mid";
  return "premium";
}

export function inferStyleTagsFromText(
  text: string,
  categorySlug?: string
): string[] {
  const tags = new Set<string>();
  const lower = text.toLowerCase();
  const cat = (categorySlug ?? "").toLowerCase();

  if (cat === "streetwear" || /ستريت|هودي|كارغو|street/.test(lower)) {
    tags.add("streetwear");
  }
  if (/أوفرسايز|oversized|واسع|بوكسي|boxy/.test(lower)) {
    tags.add("oversized");
  }
  if (/كيمونو|عباي|فستان|درابيه|محتشم|modest|abaya/.test(lower)) {
    tags.add("modest");
  }
  if (/بليزر|فورمال|رسمي|كلاسيك|سمارت|بدلة|formal|tailored/.test(lower)) {
    tags.add("formal");
  }
  if (/دينيم|جينز|denim|jeans/.test(lower)) {
    tags.add("denim");
  }
  if (/كتان|لينن|linen/.test(lower)) {
    tags.add("linen");
  }
  if (
    cat === "basics" ||
    tags.size === 0 ||
    /تيشيرت|سويتر|بيزك|قطن|سادة|basic/.test(lower)
  ) {
    tags.add("basic");
  }

  return Array.from(tags).slice(0, 3);
}
