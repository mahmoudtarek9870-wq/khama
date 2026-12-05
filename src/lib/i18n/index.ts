import {
  normalizeStyleTag,
  type NormalizedStyleTag,
  type StorePriceTier,
  type StoreSortMode,
} from "../ranking/ranking_config";
import { AR_DICTIONARY } from "./ar";
import { EN_DICTIONARY } from "./en";
import {
  DEFAULT_LOCALE,
  type Locale,
  type TranslationDictionary,
  type TranslationKey,
} from "./types";

export {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  type Locale,
  type TranslationDictionary,
  type TranslationKey,
} from "./types";

export function normalizeLocale(val?: string | null): Locale {
  return val === "en" ? "en" : DEFAULT_LOCALE;
}

export function getDirection(locale: Locale): "rtl" | "ltr" {
  return locale === "en" ? "ltr" : "rtl";
}

export function getDictionary(locale: Locale): TranslationDictionary {
  return locale === "en" ? EN_DICTIONARY : AR_DICTIONARY;
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const dict = getDictionary(locale);
  let text = dict[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * Picks localized DB text with strict fallback to Arabic when optional English text is empty.
 */
export function localizedField(
  locale: Locale,
  arValue: string,
  enValue?: string | null
): string {
  if (locale === "en" && enValue && enValue.trim().length > 0) {
    return enValue.trim();
  }
  return arValue;
}

export function formatCurrency(amount: number, locale: Locale = "ar"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(amount);
  return locale === "en" ? `EGP ${formatted}` : `${formatted} ج.م`;
}

export function getStyleTagLabel(tag: string, locale: Locale): string {
  const normalized = normalizeStyleTag(tag) as NormalizedStyleTag;
  const key = `style_${normalized}` as TranslationKey;
  const dict = getDictionary(locale);
  return dict[key] ?? tag;
}

export function getPriceTierLabel(
  tier: StorePriceTier,
  locale: Locale
): string {
  const key = `tier_${tier}` as TranslationKey;
  return getDictionary(locale)[key];
}

export function getStoreSortLabel(
  sort: StoreSortMode,
  locale: Locale
): string {
  const key = `sort_${sort}` as TranslationKey;
  return getDictionary(locale)[key];
}

/**
 * Bidirectional Arabic <-> English clothing search synonyms so queries in either
 * language match Arabic, English, category slugs, and store style tags.
 */
export const BILINGUAL_SEARCH_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ["oversized", "oversize", "boxy", "relaxed", "أوفرسايز", "اوفرسايز", "واسع", "بوكسي"],
  ["streetwear", "street", "ستريت وير", "ستريت", "كاجوال"],
  ["basic", "basics", "minimal", "بيزك", "بيزكس", "أساسي", "اساسي", "يومي", "سادة"],
  ["formal", "tailored", "blazer", "suit", "classic", "فورمال", "رسمي", "كلاسيك", "بليزر", "سمارت"],
  ["modest", "abaya", "kimono", "محتشم", "محتشمة", "عباية", "عبايات", "كيمونو"],
  ["denim", "jeans", "selvedge", "دينيم", "دنيم", "جينز"],
  ["linen", "ktān", "كتان", "لينن"],
  ["hoodie", "hoodies", "هودي", "هوديز"],
  ["crewneck", "sweatshirt", "sweater", "سويتشيرت", "كرو نيك", "سويتر"],
  ["t-shirt", "tshirt", "tee", "تيشيرت", "تي شيرت"],
  ["cargo", "cargos", "pants", "trousers", "كارغو", "بنطلون"],
  ["shirt", "overshirt", "قميص", "أوفرشيرت", "اوفرشيرت"],
  ["dress", "فستان", "دريس"],
  ["jacket", "coat", "جاكيت", "معطف"],
  ["cotton", "قطن", "أقطان", "اقطان"],
  ["men", "mens", "رجالي", "شبابي"],
  ["women", "womens", "حريمي", "نسائي"],
];

export interface ExpandedBilingualSearch {
  rawTerm: string;
  terms: string[];
  matchedStyleTags: string[];
}

const KNOWN_STYLE_TOKENS: ReadonlyArray<{
  styleTag: NormalizedStyleTag;
  triggers: readonly string[];
}> = [
  { styleTag: "oversized", triggers: ["oversized", "oversize", "boxy", "أوفرسايز", "اوفرسايز", "واسع", "بوكسي"] },
  { styleTag: "streetwear", triggers: ["streetwear", "street", "ستريت وير", "ستريت", "هودي", "hoodie"] },
  { styleTag: "basic", triggers: ["basic", "basics", "minimal", "بيزك", "بيزكس", "أساسي", "سادة"] },
  { styleTag: "formal", triggers: ["formal", "tailored", "blazer", "فورمال", "رسمي", "بليزر", "سمارت"] },
  { styleTag: "modest", triggers: ["modest", "abaya", "kimono", "محتشم", "محتشمة", "عباية", "كيمونو"] },
  { styleTag: "denim", triggers: ["denim", "jeans", "دينيم", "دنيم", "جينز"] },
  { styleTag: "linen", triggers: ["linen", "كتان", "لينن"] },
];

export function expandBilingualSearchQuery(
  rawQuery: string
): ExpandedBilingualSearch {
  const clean = rawQuery.trim();
  if (!clean) {
    return { rawTerm: "", terms: [], matchedStyleTags: [] };
  }

  const lower = clean.toLowerCase();
  const expandedSet = new Set<string>([clean, lower]);
  const tokens = lower.split(/\s+/).filter((t) => t.length >= 2);
  for (const tok of tokens) {
    expandedSet.add(tok);
  }

  for (const group of BILINGUAL_SEARCH_SYNONYM_GROUPS) {
    const hits = group.some((kw) => {
      const k = kw.toLowerCase();
      return lower.includes(k) || tokens.includes(k);
    });
    if (hits) {
      for (const kw of group) {
        expandedSet.add(kw);
      }
    }
  }

  const matchedStyleTags: string[] = [];
  for (const item of KNOWN_STYLE_TOKENS) {
    if (
      item.triggers.some((trig) => lower.includes(trig.toLowerCase()))
    ) {
      matchedStyleTags.push(item.styleTag);
    }
  }

  return {
    rawTerm: clean,
    terms: Array.from(expandedSet).slice(0, 24),
    matchedStyleTags,
  };
}
