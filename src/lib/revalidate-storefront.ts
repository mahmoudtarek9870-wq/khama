import { revalidatePath } from "next/cache";
import { encodeRouteSlug } from "@/lib/slugs";

function safeRevalidatePath(path: string, type?: "page" | "layout") {
  try {
    if (type) {
      revalidatePath(path, type);
    } else {
      revalidatePath(path);
    }
  } catch {
    // Ignore when called outside Next.js server request context (e.g., unit tests)
  }
}

/**
 * Revalidates public storefront pages and any affected product, outfit, or brand
 * detail pages (both decoded and percent-encoded paths for Arabic/Unicode slugs).
 */
export function revalidateStorefrontPaths(options?: {
  productSlugs?: Iterable<string>;
  vendorSlugs?: Iterable<string>;
  outfitSlugs?: Iterable<string>;
}) {
  safeRevalidatePath("/");
  safeRevalidatePath("/shop");
  safeRevalidatePath("/outfits");

  const seenProducts = new Set<string>();
  for (const rawSlug of options?.productSlugs ?? []) {
    const slug = rawSlug.trim();
    if (!slug || seenProducts.has(slug)) continue;
    seenProducts.add(slug);
    safeRevalidatePath(`/product/${slug}`);
    const encoded = encodeRouteSlug(slug);
    if (encoded !== slug) {
      safeRevalidatePath(`/product/${encoded}`);
    }
  }

  const seenVendors = new Set<string>();
  for (const rawSlug of options?.vendorSlugs ?? []) {
    const slug = rawSlug.trim();
    if (!slug || seenVendors.has(slug)) continue;
    seenVendors.add(slug);
    safeRevalidatePath(`/brand/${slug}`);
    const encoded = encodeRouteSlug(slug);
    if (encoded !== slug) {
      safeRevalidatePath(`/brand/${encoded}`);
    }
  }

  const seenOutfits = new Set<string>();
  for (const rawSlug of options?.outfitSlugs ?? []) {
    const slug = rawSlug.trim();
    if (!slug || seenOutfits.has(slug)) continue;
    seenOutfits.add(slug);
    safeRevalidatePath(`/outfits/${slug}`);
    const encoded = encodeRouteSlug(slug);
    if (encoded !== slug) {
      safeRevalidatePath(`/outfits/${encoded}`);
    }
  }
}
