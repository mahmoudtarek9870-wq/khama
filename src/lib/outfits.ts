import type { Prisma, ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/constants";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";
import {
  normalizeProductGender,
  prioritizeByGender,
  type GenderPreference,
  type ProductGender,
} from "@/lib/gender";

export interface OutfitPieceVariantDTO {
  id: string;
  size: ProductSize;
  colorName: string;
  colorHex: string;
  sku: string;
  stockQuantity: number;
  priceOverride: number | null;
}

export interface OutfitPieceProductDTO {
  id: string;
  title: string;
  titleEn: string | null;
  slug: string;
  gender: ProductGender;
  description: string;
  descriptionEn: string | null;
  basePrice: number;
  sizeChartJson: string;
  isActive: boolean;
  category: {
    id: string;
    name: string;
    nameEn: string | null;
    slug: string;
  };
  images: {
    id: string;
    imageUrl: string;
    variantId: string | null;
    sortOrder: number;
  }[];
  variants: OutfitPieceVariantDTO[];
  colors: { colorName: string; colorHex: string; imageUrl: string }[];
  availableSizes: ProductSize[];
  totalStock: number;
  reviews: { fitFeedback: "RUNS_SMALL" | "TRUE_TO_SIZE" | "RUNS_LARGE" }[];
}

export interface OutfitItemDTO {
  id: string;
  productId: string;
  sortOrder: number;
  product: OutfitPieceProductDTO;
}

export interface OutfitDTO {
  id: string;
  vendorId: string;
  slug: string;
  gender: ProductGender;
  title: string;
  titleEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string;
  bundlePrice: number;
  individualTotal: number;
  savingsAmount: number;
  savingsPercent: number;
  isActive: boolean;
  isAvailable: boolean;
  activePiecesCount: number;
  totalPiecesCount: number;
  createdAt: string;
  updatedAt: string;
  vendor: {
    id: string;
    storeName: string;
    storeNameEn: string | null;
    slug: string;
    logoUrl: string;
    bio: string;
    bioEn: string | null;
    returnPolicy: string;
    returnPolicyEn: string | null;
    freeShippingThreshold: number | null;
    isVerified: boolean;
  };
  items: OutfitItemDTO[];
}

export const OUTFIT_QUERY_INCLUDE = {
  vendor: {
    select: {
      id: true,
      storeName: true,
      storeNameEn: true,
      slug: true,
      logoUrl: true,
      bio: true,
      bioEn: true,
      returnPolicy: true,
      returnPolicyEn: true,
      freeShippingThreshold: true,
      isVerified: true,
      status: true,
    },
  },
  items: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: {
        include: {
          category: {
            select: { id: true, name: true, nameEn: true, slug: true },
          },
          images: { orderBy: { sortOrder: "asc" as const } },
          variants: {
            orderBy: [{ colorName: "asc" as const }, { size: "asc" as const }],
          },
          reviews: {
            select: { fitFeedback: true },
          },
        },
      },
    },
  },
} satisfies Prisma.OutfitInclude;

type RawOutfitRecord = Prisma.OutfitGetPayload<{
  include: typeof OUTFIT_QUERY_INCLUDE;
}>;

export function formatOutfitDTO(outfit: RawOutfitRecord): OutfitDTO {
  const activeItems = outfit.items.filter(
    (item) =>
      item.product.isActive && item.product.vendorId === outfit.vendorId
  );

  const individualTotal = roundMoney(
    activeItems.reduce((sum, item) => sum + item.product.basePrice, 0)
  );
  const bundlePrice = roundMoney(outfit.bundlePrice);
  const savingsAmount =
    individualTotal > bundlePrice
      ? roundMoney(individualTotal - bundlePrice)
      : 0;
  const savingsPercent =
    individualTotal > 0 && savingsAmount > 0
      ? Math.round((savingsAmount / individualTotal) * 100)
      : 0;

  // Outfit is available ONLY when active, vendor is approved, ALL linked items remain active,
  // there are at least 2 active pieces, and EVERY piece has at least 1 in-stock variant.
  const allPiecesInStock =
    activeItems.length >= 2 &&
    activeItems.length === outfit.items.length &&
    activeItems.every((item) =>
      item.product.variants.some((v) => v.stockQuantity > 0)
    );

  const isAvailable =
    outfit.isActive &&
    outfit.vendor.status === "APPROVED" &&
    allPiecesInStock;

  const items: OutfitItemDTO[] = outfit.items.map((item) => {
    const p = item.product;
    const colorMap = new Map<
      string,
      { colorName: string; colorHex: string; imageUrl: string }
    >();
    const sizesSet = new Set<ProductSize>();
    let totalStock = 0;

    for (const v of p.variants) {
      totalStock += v.stockQuantity;
      if (v.stockQuantity > 0) {
        sizesSet.add(v.size);
      }
      if (!colorMap.has(v.colorHex)) {
        const variantImg =
          p.images.find((img) => img.variantId === v.id)?.imageUrl ??
          p.images[0]?.imageUrl ??
          `/api/garment-svg?type=tee&color=${encodeURIComponent(v.colorHex)}`;
        colorMap.set(v.colorHex, {
          colorName: v.colorName,
          colorHex: v.colorHex,
          imageUrl: variantImg,
        });
      }
    }

    return {
      id: item.id,
      productId: item.productId,
      sortOrder: item.sortOrder,
      product: {
        id: p.id,
        title: p.title,
        titleEn: p.titleEn,
        slug: p.slug,
        gender: normalizeProductGender(p.gender),
        description: p.description,
        descriptionEn: p.descriptionEn,
        basePrice: p.basePrice,
        sizeChartJson: p.sizeChartJson,
        isActive: p.isActive,
        category: p.category,
        images: p.images,
        variants: p.variants,
        colors: Array.from(colorMap.values()),
        availableSizes: Array.from(sizesSet),
        totalStock,
        reviews: p.reviews,
      },
    };
  });

  return {
    id: outfit.id,
    vendorId: outfit.vendorId,
    slug: outfit.slug,
    gender: normalizeProductGender(outfit.gender),
    title: outfit.title,
    titleEn: outfit.titleEn,
    description: outfit.description,
    descriptionEn: outfit.descriptionEn,
    imageUrl: outfit.imageUrl,
    bundlePrice,
    individualTotal,
    savingsAmount,
    savingsPercent,
    isActive: outfit.isActive,
    isAvailable,
    activePiecesCount: activeItems.length,
    totalPiecesCount: outfit.items.length,
    createdAt: outfit.createdAt.toISOString(),
    updatedAt: outfit.updatedAt.toISOString(),
    vendor: {
      id: outfit.vendor.id,
      storeName: outfit.vendor.storeName,
      storeNameEn: outfit.vendor.storeNameEn,
      slug: outfit.vendor.slug,
      logoUrl: outfit.vendor.logoUrl,
      bio: outfit.vendor.bio,
      bioEn: outfit.vendor.bioEn,
      returnPolicy: outfit.vendor.returnPolicy,
      returnPolicyEn: outfit.vendor.returnPolicyEn,
      freeShippingThreshold: outfit.vendor.freeShippingThreshold,
      isVerified: outfit.vendor.isVerified,
    },
    items,
  };
}

export async function queryPublicOutfits(options?: {
  vendorId?: string;
  gender?: GenderPreference;
  genderAffinityWeights?: Partial<Record<ProductGender, number>>;
  limit?: number;
  includeUnavailable?: boolean;
}): Promise<OutfitDTO[]> {
  const genderWhere =
    options?.gender === "MEN" || options?.gender === "WOMEN"
      ? { gender: { in: [options.gender, "UNISEX"] } }
      : {};

  const rows = await prisma.outfit.findMany({
    where: {
      isActive: true,
      vendor: { status: "APPROVED" },
      ...(options?.vendorId ? { vendorId: options.vendorId } : {}),
      ...genderWhere,
    },
    orderBy: { createdAt: "desc" },
    include: OUTFIT_QUERY_INCLUDE,
  });

  let formatted = rows.map(formatOutfitDTO);
  if (options?.includeUnavailable === false) {
    formatted = formatted.filter((o) => o.isAvailable);
  }
  const ordered = options?.gender
    ? prioritizeByGender(
        formatted,
        options.gender,
        options.genderAffinityWeights
      )
    : formatted;

  if (options?.limit && options.limit > 0) {
    return ordered.slice(0, options.limit);
  }
  return ordered;
}

export async function queryPublicOutfitBySlug(
  rawSlug: string
): Promise<OutfitDTO | null> {
  const slug = decodeRouteSlug(rawSlug);
  if (!isSafeRouteSlug(slug)) return null;
  const row = await prisma.outfit.findUnique({
    where: { slug },
    include: OUTFIT_QUERY_INCLUDE,
  });
  if (!row || !row.isActive || row.vendor.status !== "APPROVED") {
    return null;
  }
  return formatOutfitDTO(row);
}

/**
 * Computes pro-rata discounted line pricing for an outfit bundle so sum(lineTotal)
 * matches effectiveTotal === Math.min(individualSum, bundlePrice) * bundleQty down to the cent/piastre.
 * Never produces negative discount if selected variant overrides cost less than bundlePrice.
 */
export function distributeBundleProRata(params: {
  items: { unitPrice: number }[];
  bundlePrice: number;
  bundleQuantity: number;
}): {
  individualUnitSum: number;
  effectiveBundleUnitPrice: number;
  effectiveUnitPrices: number[];
  effectiveLineTotals: number[];
  bundleDiscountTotal: number;
} {
  const qty = Math.max(1, Math.floor(params.bundleQuantity));
  const individualUnitSum = roundMoney(
    params.items.reduce((sum, i) => sum + i.unitPrice, 0)
  );
  const safeBundlePrice = roundMoney(params.bundlePrice);
  const effectiveBundleUnitPrice =
    individualUnitSum > 0 && safeBundlePrice < individualUnitSum
      ? safeBundlePrice
      : individualUnitSum;

  const targetBundleLineTotal = roundMoney(effectiveBundleUnitPrice * qty);
  const individualLineTotal = roundMoney(individualUnitSum * qty);
  const bundleDiscountTotal = roundMoney(
    Math.max(0, individualLineTotal - targetBundleLineTotal)
  );

  if (bundleDiscountTotal <= 0 || params.items.length === 0) {
    return {
      individualUnitSum,
      effectiveBundleUnitPrice,
      effectiveUnitPrices: params.items.map((i) => roundMoney(i.unitPrice)),
      effectiveLineTotals: params.items.map((i) =>
        roundMoney(i.unitPrice * qty)
      ),
      bundleDiscountTotal: 0,
    };
  }

  // Distribute effectiveBundleUnitPrice exact across 1 unit of each piece so
  // unitPrice * qty matches targetBundleLineTotal with zero drift for any qty >= 1.
  let runningUnitSum = 0;
  const effectiveUnitPrices: number[] = [];
  const effectiveLineTotals: number[] = [];

  params.items.forEach((item, idx) => {
    if (idx === params.items.length - 1) {
      const lastUnit = roundMoney(effectiveBundleUnitPrice - runningUnitSum);
      effectiveUnitPrices.push(lastUnit);
      effectiveLineTotals.push(roundMoney(lastUnit * qty));
    } else {
      const shareRatio =
        individualUnitSum > 0 ? item.unitPrice / individualUnitSum : 0;
      const discountedUnit = roundMoney(effectiveBundleUnitPrice * shareRatio);
      effectiveUnitPrices.push(discountedUnit);
      effectiveLineTotals.push(roundMoney(discountedUnit * qty));
      runningUnitSum = roundMoney(runningUnitSum + discountedUnit);
    }
  });

  return {
    individualUnitSum,
    effectiveBundleUnitPrice,
    effectiveUnitPrices,
    effectiveLineTotals,
    bundleDiscountTotal,
  };
}
