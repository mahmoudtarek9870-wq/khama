import type { Locale } from "@/lib/i18n/types";

export const PRODUCT_GENDERS = ["MEN", "WOMEN", "UNISEX"] as const;
export type ProductGender = (typeof PRODUCT_GENDERS)[number];

export const GENDER_PREFERENCES = ["ALL", "MEN", "WOMEN"] as const;
export type GenderPreference = (typeof GENDER_PREFERENCES)[number];

export interface VendorGenderMix {
  MEN: number;
  WOMEN: number;
  UNISEX: number;
}

export const GENDER_PREF_COOKIE_NAME = "mersal_gender_pref";
export const GENDER_PREF_STORAGE_KEY = "mersal_gender_pref";
export const GENDER_PREF_MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180 days

export function normalizeProductGender(
  raw: string | null | undefined,
  fallback: ProductGender = "UNISEX"
): ProductGender {
  const upper = raw?.trim().toUpperCase();
  if (upper === "MEN" || upper === "WOMEN" || upper === "UNISEX") {
    return upper;
  }
  return fallback;
}

export function normalizeGenderPreference(
  raw: string | null | undefined,
  fallback: GenderPreference = "ALL"
): GenderPreference {
  const upper = raw?.trim().toUpperCase();
  if (upper === "ALL" || upper === "MEN" || upper === "WOMEN") {
    return upper;
  }
  return fallback;
}

export function getMatchingProductGenders(
  pref: GenderPreference
): ProductGender[] | null {
  if (pref === "MEN") return ["MEN", "UNISEX"];
  if (pref === "WOMEN") return ["WOMEN", "UNISEX"];
  return null;
}

/**
 * Prioritizes direct gender matches (MEN or WOMEN) ahead of UNISEX while
 * preserving the relative order produced by the caller's chosen sort mode.
 */
export function prioritizeByGender<T extends { gender: string }>(
  items: readonly T[],
  pref: GenderPreference,
  implicitWeights?: Partial<Record<ProductGender, number>> | null
): T[] {
  if (pref === "MEN" || pref === "WOMEN") {
    const direct: T[] = [];
    const unisex: T[] = [];
    for (const item of items) {
      const g = normalizeProductGender(item.gender);
      if (g === pref) {
        direct.push(item);
      } else if (g === "UNISEX") {
        unisex.push(item);
      }
    }
    return [...direct, ...unisex];
  }

  // In ALL mode, preserve balanced editorial order unless strong implicit affinity exists;
  // never hide any gender—only gently lift clearly preferred items in top slice.
  const menW = implicitWeights?.MEN ?? 0;
  const womenW = implicitWeights?.WOMEN ?? 0;
  if (Math.abs(menW - womenW) < 2) {
    return [...items];
  }

  const dominant: ProductGender = menW > womenW ? "MEN" : "WOMEN";
  const preferred: T[] = [];
  const rest: T[] = [];
  items.forEach((item, idx) => {
    const g = normalizeProductGender(item.gender);
    if (g === dominant && idx < 24) {
      preferred.push(item);
    } else {
      rest.push(item);
    }
  });
  return [...preferred, ...rest];
}

export function suggestOutfitGender(
  pieceGenders: readonly (string | null | undefined)[]
): ProductGender {
  const normalized = pieceGenders.map((g) => normalizeProductGender(g));
  const hasMen = normalized.includes("MEN");
  const hasWomen = normalized.includes("WOMEN");

  if (hasMen && !hasWomen) return "MEN";
  if (hasWomen && !hasMen) return "WOMEN";
  return "UNISEX";
}

export function parseGenderMixJson(
  raw: string | null | undefined
): VendorGenderMix {
  if (!raw) return { MEN: 0, WOMEN: 0, UNISEX: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ProductGender, unknown>>;
    const safeCount = (val: unknown) =>
      typeof val === "number" && Number.isFinite(val) && val >= 0
        ? Math.floor(val)
        : 0;
    return {
      MEN: safeCount(parsed.MEN),
      WOMEN: safeCount(parsed.WOMEN),
      UNISEX: safeCount(parsed.UNISEX),
    };
  } catch {
    return { MEN: 0, WOMEN: 0, UNISEX: 0 };
  }
}

export function getProductGenderLabel(
  gender: string | null | undefined,
  locale: Locale
): string {
  const norm = normalizeProductGender(gender);
  if (locale === "en") {
    if (norm === "MEN") return "Men";
    if (norm === "WOMEN") return "Women";
    return "Unisex";
  }
  if (norm === "MEN") return "رجالي";
  if (norm === "WOMEN") return "حريمي";
  return "للجنسين";
}

export function getGenderPreferenceLabel(
  pref: string | null | undefined,
  locale: Locale
): string {
  const norm = normalizeGenderPreference(pref);
  if (locale === "en") {
    if (norm === "MEN") return "Men";
    if (norm === "WOMEN") return "Women";
    return "All";
  }
  if (norm === "MEN") return "رجالي";
  if (norm === "WOMEN") return "حريمي";
  return "الكل";
}
