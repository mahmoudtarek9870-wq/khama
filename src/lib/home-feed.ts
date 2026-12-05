export const HOME_SLOTS_PER_PAGE = 12;
export const HOME_MAX_OUTFITS_PER_PAGE = 2;
export const HOME_PRODUCTS_PER_OUTFIT_GAP = 5;

export interface HomeFeedSlicePlan {
  page: number;
  totalItems: number;
  totalPages: number;
  outfitsBeforePage: number;
  outfitsOnPage: number;
  productsOnPage: number;
  productSkip: number;
}

export type HomeFeedItem<P, O> =
  | { kind: "product"; item: P }
  | { kind: "outfit"; item: O };

/**
 * Computes deterministic pagination slices for a unified 12-card homepage feed
 * combining products and interleaved outfits (up to 2 outfits per page).
 */
export function computeHomeFeedSlice(params: {
  totalProducts: number;
  totalOutfits: number;
  requestedPage?: number;
}): HomeFeedSlicePlan {
  const totalProducts = Math.max(0, Math.floor(params.totalProducts));
  const totalOutfits = Math.max(0, Math.floor(params.totalOutfits));
  const totalItems = totalProducts + totalOutfits;
  const totalPages = Math.max(1, Math.ceil(totalItems / HOME_SLOTS_PER_PAGE));

  const rawPage = params.requestedPage ?? 1;
  const normalizedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const page = Math.min(normalizedPage, totalPages);

  const outfitsBeforePage = Math.min(
    totalOutfits,
    (page - 1) * HOME_MAX_OUTFITS_PER_PAGE
  );
  const outfitsOnPage = Math.min(
    HOME_MAX_OUTFITS_PER_PAGE,
    Math.max(0, totalOutfits - outfitsBeforePage)
  );
  const productsOnPage = HOME_SLOTS_PER_PAGE - outfitsOnPage;
  const productSkip = (page - 1) * HOME_SLOTS_PER_PAGE - outfitsBeforePage;

  return {
    page,
    totalItems,
    totalPages,
    outfitsBeforePage,
    outfitsOnPage,
    productsOnPage,
    productSkip,
  };
}

/**
 * Interleaves up to 2 outfits after every 5 products on a homepage page:
 * - 2 outfits -> 5 products, Outfit #1, 5 products, Outfit #2
 * - 1 outfit  -> 5 products, Outfit #1, remaining 6 products
 * - 0 outfits -> all 12 products
 */
export function interleaveHomeFeed<P, O>(
  pageProducts: readonly P[],
  pageOutfits: readonly O[]
): HomeFeedItem<P, O>[] {
  const feed: HomeFeedItem<P, O>[] = [];
  let pIdx = 0;
  let oIdx = 0;

  while (pIdx < pageProducts.length || oIdx < pageOutfits.length) {
    let chunk = 0;
    while (pIdx < pageProducts.length && chunk < HOME_PRODUCTS_PER_OUTFIT_GAP) {
      feed.push({ kind: "product", item: pageProducts[pIdx++]! });
      chunk++;
    }
    if (oIdx < pageOutfits.length) {
      feed.push({ kind: "outfit", item: pageOutfits[oIdx++]! });
    }
  }

  return feed;
}

/**
 * Convenience wrapper combining slice computation, array slicing, and interleaving.
 */
export function buildHomeFeedPage<P, O>(params: {
  allProducts: readonly P[];
  allOutfits: readonly O[];
  requestedPage?: number;
}): HomeFeedSlicePlan & { items: HomeFeedItem<P, O>[] } {
  const plan = computeHomeFeedSlice({
    totalProducts: params.allProducts.length,
    totalOutfits: params.allOutfits.length,
    requestedPage: params.requestedPage,
  });

  const pageProducts = params.allProducts.slice(
    plan.productSkip,
    plan.productSkip + plan.productsOnPage
  );
  const pageOutfits = params.allOutfits.slice(
    plan.outfitsBeforePage,
    plan.outfitsBeforePage + plan.outfitsOnPage
  );

  return {
    ...plan,
    items: interleaveHomeFeed(pageProducts, pageOutfits),
  };
}
