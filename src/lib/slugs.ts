/**
 * Shared utilities for safe URL slug decoding, validation, encoding,
 * and clean ASCII slug generation for newly created items.
 */

/**
 * Safely decodes a dynamic `[slug]` route param, falling back to the raw value
 * on malformed percent-encoding, and trims surrounding whitespace.
 */
export function decodeRouteSlug(rawSlug: string): string {
  const value = typeof rawSlug === "string" ? rawSlug : "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

/**
 * Rejects empty, overly long, traversal (`..`, `/`, `\`), whitespace, or
 * control-character slugs while safely permitting Unicode/Arabic letters.
 */
export function isSafeRouteSlug(slug: string): boolean {
  if (!slug || slug.length > 200) return false;
  if (/[\u0000-\u001F\u007F\s]/.test(slug)) return false;
  if (slug.includes("/") || slug.includes("\\") || slug.includes("..")) {
    return false;
  }
  return true;
}

/**
 * Encodes a slug into a single safe URL segment without changing ASCII slugs.
 */
export function encodeRouteSlug(slug: string): string {
  return encodeURIComponent(slug.trim());
}

/**
 * Normalizes text to a lowercase ASCII `[a-z0-9-]` fragment.
 */
export function toAsciiSlugPart(
  text: string | null | undefined,
  maxLen = 48
): string {
  if (!text) return "";
  const cleaned = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).replace(/-+$/g, "");
}

function randomHex(byteCount = 3): string {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Generates clean, shareable ASCII slugs (`[a-z0-9-]+`) for newly created
 * products, outfits, and brands. Prefers `englishText` (e.g., `titleEn` /
 * `storeNameEn`), falls back to ASCII words in `primaryText`, and uses
 * `<fallbackPrefix>-<6-hex>` when only Arabic/non-Latin text is supplied.
 */
export function generateAsciiSlug(options: {
  englishText?: string | null;
  primaryText?: string | null;
  fallbackPrefix?: string;
}): string {
  const enPart = toAsciiSlugPart(options.englishText);
  const rawPrimaryPart = enPart ? "" : toAsciiSlugPart(options.primaryText);
  const primaryPart = rawPrimaryPart.length >= 2 ? rawPrimaryPart : "";
  const fallbackPart = toAsciiSlugPart(options.fallbackPrefix, 32) || "item";
  const base = enPart || primaryPart || fallbackPart;
  return `${base}-${randomHex(3)}`;
}
