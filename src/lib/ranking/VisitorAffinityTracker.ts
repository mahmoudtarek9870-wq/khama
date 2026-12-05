import type { ProductSize } from "@prisma/client";
import {
  ALL_SIZES,
  RANKING_CONFIG,
  normalizeStyleTag,
  type StorePriceTier,
} from "./ranking_config";

export interface VisitorAffinityProfile {
  preferred_size: ProductSize | null;
  style_weights: Record<string, number>;
  price_tier_counts: Record<StorePriceTier, number>;
  updated_at: number;
}

const MS_PER_DAY = 86_400_000;

export function createEmptyAffinityProfile(
  nowMs: number = Date.now()
): VisitorAffinityProfile {
  return {
    preferred_size: null,
    style_weights: {},
    price_tier_counts: {
      budget: 0,
      mid: 0,
      premium: 0,
    },
    updated_at: nowMs,
  };
}

/**
 * Applies half-life time decay to stored weights and prunes lowest-weight
 * style entries so the localStorage/payload footprint remains tiny.
 */
export function decayAndPruneAffinityProfile(
  profile: VisitorAffinityProfile,
  nowMs: number = Date.now()
): VisitorAffinityProfile {
  const { halfLifeDays, maxEntriesPerDimension } = RANKING_CONFIG.tracker;
  const ageDays = Math.max(0, (nowMs - (profile.updated_at || nowMs)) / MS_PER_DAY);
  const decayFactor =
    ageDays > 0 ? Math.pow(0.5, ageDays / Math.max(1, halfLifeDays)) : 1;

  const decayedStyles: Array<[string, number]> = [];
  for (const [rawTag, rawWeight] of Object.entries(profile.style_weights ?? {})) {
    if (!Number.isFinite(rawWeight) || rawWeight <= 0) continue;
    const w = Math.round(rawWeight * decayFactor * 1000) / 1000;
    if (w >= 0.05) {
      decayedStyles.push([normalizeStyleTag(rawTag), w]);
    }
  }

  // Merge duplicates after normalization and keep only top N entries
  const mergedMap = new Map<string, number>();
  for (const [tag, weight] of decayedStyles) {
    mergedMap.set(tag, Math.round(((mergedMap.get(tag) ?? 0) + weight) * 1000) / 1000);
  }
  const prunedStyles = Array.from(mergedMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxEntriesPerDimension);

  const rawTiers = profile.price_tier_counts ?? { budget: 0, mid: 0, premium: 0 };
  const decayTier = (val: unknown) => {
    const num = typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 0;
    const scaled = Math.round(num * decayFactor * 1000) / 1000;
    return scaled >= 0.05 ? scaled : 0;
  };

  const validSize = ALL_SIZES.includes(profile.preferred_size as ProductSize)
    ? (profile.preferred_size as ProductSize)
    : null;

  return {
    preferred_size: validSize,
    style_weights: Object.fromEntries(prunedStyles),
    price_tier_counts: {
      budget: decayTier(rawTiers.budget),
      mid: decayTier(rawTiers.mid),
      premium: decayTier(rawTiers.premium),
    },
    updated_at: nowMs,
  };
}

export function parseAffinityPayload(
  raw: string | null | undefined,
  nowMs: number = Date.now()
): VisitorAffinityProfile {
  if (!raw || raw.trim().length === 0) {
    return createEmptyAffinityProfile(nowMs);
  }
  try {
    const parsed = JSON.parse(raw) as Partial<VisitorAffinityProfile>;
    return decayAndPruneAffinityProfile(
      {
        preferred_size: (parsed.preferred_size as ProductSize) ?? null,
        style_weights:
          parsed.style_weights && typeof parsed.style_weights === "object"
            ? parsed.style_weights
            : {},
        price_tier_counts:
          parsed.price_tier_counts && typeof parsed.price_tier_counts === "object"
            ? {
                budget: Number(parsed.price_tier_counts.budget ?? 0),
                mid: Number(parsed.price_tier_counts.mid ?? 0),
                premium: Number(parsed.price_tier_counts.premium ?? 0),
              }
            : { budget: 0, mid: 0, premium: 0 },
        updated_at:
          typeof parsed.updated_at === "number" ? parsed.updated_at : nowMs,
      },
      nowMs
    );
  } catch {
    return createEmptyAffinityProfile(nowMs);
  }
}

export function serializeAffinityPayload(
  profile: VisitorAffinityProfile
): string {
  const cleaned = decayAndPruneAffinityProfile(profile);
  return JSON.stringify(cleaned);
}

function readBrowserProfile(): VisitorAffinityProfile {
  if (typeof window === "undefined") {
    return createEmptyAffinityProfile();
  }
  try {
    const raw = window.localStorage.getItem(RANKING_CONFIG.tracker.storageKey);
    return parseAffinityPayload(raw);
  } catch {
    return createEmptyAffinityProfile();
  }
}

function writeBrowserProfile(profile: VisitorAffinityProfile): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = serializeAffinityPayload(profile);
    window.localStorage.setItem(RANKING_CONFIG.tracker.storageKey, serialized);
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export const VisitorAffinityTracker = {
  getProfile(): VisitorAffinityProfile {
    return readBrowserProfile();
  },

  recordPreferredSize(size: ProductSize): VisitorAffinityProfile {
    const current = readBrowserProfile();
    const updated: VisitorAffinityProfile = {
      ...current,
      preferred_size: ALL_SIZES.includes(size) ? size : current.preferred_size,
      updated_at: Date.now(),
    };
    writeBrowserProfile(updated);
    return updated;
  },

  recordStoreView(styleTags: string[], priceTier?: StorePriceTier): VisitorAffinityProfile {
    return VisitorAffinityTracker.recordInteraction({
      styleTags,
      styleWeightDelta: 1,
      priceTier,
      priceTierWeightDelta: 0.5,
    });
  },

  recordProductClick(
    styleTags: string[],
    priceTier?: StorePriceTier
  ): VisitorAffinityProfile {
    return VisitorAffinityTracker.recordInteraction({
      styleTags,
      styleWeightDelta: 2,
      priceTier,
      priceTierWeightDelta: 1,
    });
  },

  recordAddToCart(
    styleTags: string[],
    priceTier?: StorePriceTier,
    size?: ProductSize
  ): VisitorAffinityProfile {
    const current = readBrowserProfile();
    const nextStyles = { ...current.style_weights };
    for (const rawTag of styleTags) {
      const tag = normalizeStyleTag(rawTag);
      nextStyles[tag] = (nextStyles[tag] ?? 0) + 4;
    }
    const nextTiers = { ...current.price_tier_counts };
    if (priceTier) {
      nextTiers[priceTier] = (nextTiers[priceTier] ?? 0) + 2;
    }
    const updated = decayAndPruneAffinityProfile({
      preferred_size: size && ALL_SIZES.includes(size) ? size : current.preferred_size,
      style_weights: nextStyles,
      price_tier_counts: nextTiers,
      updated_at: Date.now(),
    });
    writeBrowserProfile(updated);
    return updated;
  },

  recordInteraction(params: {
    styleTags: string[];
    styleWeightDelta: number;
    priceTier?: StorePriceTier;
    priceTierWeightDelta?: number;
  }): VisitorAffinityProfile {
    const current = readBrowserProfile();
    const nextStyles = { ...current.style_weights };
    for (const rawTag of params.styleTags) {
      const tag = normalizeStyleTag(rawTag);
      nextStyles[tag] = (nextStyles[tag] ?? 0) + params.styleWeightDelta;
    }
    const nextTiers = { ...current.price_tier_counts };
    if (params.priceTier && (params.priceTierWeightDelta ?? 1) > 0) {
      nextTiers[params.priceTier] =
        (nextTiers[params.priceTier] ?? 0) + (params.priceTierWeightDelta ?? 1);
    }
    const updated = decayAndPruneAffinityProfile({
      ...current,
      style_weights: nextStyles,
      price_tier_counts: nextTiers,
      updated_at: Date.now(),
    });
    writeBrowserProfile(updated);
    return updated;
  },

  getSerializedHeaderValue(): string {
    return serializeAffinityPayload(readBrowserProfile());
  },

  clear(): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(RANKING_CONFIG.tracker.storageKey);
    } catch {
      // Ignore storage errors
    }
  },
};
