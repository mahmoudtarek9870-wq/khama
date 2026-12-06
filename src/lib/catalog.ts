import type { Prisma, ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/constants";
import {
  normalizeProductGender,
  prioritizeByGender,
  type GenderPreference,
  type ProductGender,
} from "@/lib/gender";
import { expandBilingualSearchQuery } from "@/lib/i18n";

export interface CatalogFilters {
  q?: string;
  categories?: string[];
  brands?: string[];
  sizes?: ProductSize[];
  colors?: string[];
  gender?: GenderPreference;
  genderAffinityWeights?: Partial<Record<ProductGender, number>>;
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "rating";
  limit?: number;
  vendorIdOnly?: string;
}

export interface ProductCardDTO {
  id: string;
  title: string;
  titleEn: string | null;
  slug: string;
  gender: ProductGender;
  description: string;
  descriptionEn: string | null;
  basePrice: number;
  createdAt: string;
  category: { id: string; name: string; nameEn: string | null; slug: string };
  vendor: {
    id: string;
    storeName: string;
    storeNameEn: string | null;
    slug: string;
    isVerified: boolean;
    freeShippingThreshold: number | null;
  };
  images: { id: string; imageUrl: string; variantId: string | null; sortOrder: number }[];
  variants: {
    id: string;
    size: ProductSize;
    colorName: string;
    colorHex: string;
    sku: string;
    stockQuantity: number;
    priceOverride: number | null;
  }[];
  colors: { colorName: string; colorHex: string; imageUrl: string }[];
  availableSizes: ProductSize[];
  averageRating: number;
  reviewCount: number;
  totalStock: number;
}

export async function queryCatalogProducts(
  filters: CatalogFilters = {}
): Promise<ProductCardDTO[]> {
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    vendor: {
      status: "APPROVED",
    },
  };

  if (filters.vendorIdOnly) {
    where.vendorId = filters.vendorIdOnly;
  }

  if (filters.gender === "MEN" || filters.gender === "WOMEN") {
    where.gender = { in: [filters.gender, "UNISEX"] };
  }

  if (filters.q && filters.q.trim().length > 0) {
    const expanded = expandBilingualSearchQuery(filters.q);
    const searchOr: Prisma.ProductWhereInput[] = [];
    for (const term of expanded.terms) {
      searchOr.push(
        { title: { contains: term, mode: "insensitive" } },
        { titleEn: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { descriptionEn: { contains: term, mode: "insensitive" } },
        { vendor: { storeName: { contains: term, mode: "insensitive" } } },
        { vendor: { storeNameEn: { contains: term, mode: "insensitive" } } },
        { category: { name: { contains: term, mode: "insensitive" } } },
        { category: { nameEn: { contains: term, mode: "insensitive" } } },
        { category: { slug: { contains: term, mode: "insensitive" } } }
      );
    }
    for (const styleTag of expanded.matchedStyleTags) {
      searchOr.push(
        { vendor: { primaryStyleTag: styleTag } },
        { vendor: { styleTagsJson: { contains: `"${styleTag}"`, mode: "insensitive" } } }
      );
    }
    if (searchOr.length > 0) {
      where.AND = [{ OR: searchOr }];
    }
  }

  if (filters.categories && filters.categories.length > 0) {
    const matchedCats = await prisma.category.findMany({
      where: {
        OR: [
          { slug: { in: filters.categories } },
          { parent: { slug: { in: filters.categories } } },
        ],
      },
      select: { id: true },
    });
    const catIds = matchedCats.map((c) => c.id);
    if (catIds.length === 0) return [];
    where.categoryId = { in: catIds };
  }

  if (filters.brands && filters.brands.length > 0) {
    where.vendor = {
      status: "APPROVED",
      slug: { in: filters.brands },
    };
  }

  if (
    filters.minPrice !== undefined ||
    filters.maxPrice !== undefined
  ) {
    where.basePrice = {
      ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
    };
  }

  if (
    (filters.sizes && filters.sizes.length > 0) ||
    (filters.colors && filters.colors.length > 0)
  ) {
    where.variants = {
      some: {
        ...(filters.sizes && filters.sizes.length > 0
          ? { size: { in: filters.sizes }, stockQuantity: { gt: 0 } }
          : {}),
        ...(filters.colors && filters.colors.length > 0
          ? { colorHex: { in: filters.colors } }
          : {}),
      },
    };
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    filters.sort === "price_asc"
      ? { basePrice: "asc" }
      : filters.sort === "price_desc"
      ? { basePrice: "desc" }
      : { createdAt: "desc" };

  const rawProducts = await prisma.product.findMany({
    where,
    orderBy,
    select: {
      id: true,
      title: true,
      titleEn: true,
      slug: true,
      gender: true,
      description: true,
      descriptionEn: true,
      basePrice: true,
      createdAt: true,
      category: { select: { id: true, name: true, nameEn: true, slug: true } },
      vendor: {
        select: {
          id: true,
          storeName: true,
          storeNameEn: true,
          slug: true,
          isVerified: true,
          freeShippingThreshold: true,
        },
      },
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, imageUrl: true, variantId: true, sortOrder: true },
      },
      variants: {
        select: {
          id: true,
          size: true,
          colorName: true,
          colorHex: true,
          sku: true,
          stockQuantity: true,
          priceOverride: true,
        },
      },
      reviews: { select: { rating: true } },
    },
  });

  const mapped: ProductCardDTO[] = rawProducts.map((p) => {
    const reviewCount = p.reviews.length;
    const averageRating =
      reviewCount > 0
        ? roundMoney(
            p.reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
          )
        : 0;

    const colorMap = new Map<
      string,
      { colorName: string; colorHex: string; imageUrl: string }
    >();
    for (const v of p.variants) {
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

    const availableSizes = Array.from(
      new Set(p.variants.filter((v) => v.stockQuantity > 0).map((v) => v.size))
    );
    const totalStock = p.variants.reduce((sum, v) => sum + v.stockQuantity, 0);

    return {
      id: p.id,
      title: p.title,
      titleEn: p.titleEn,
      slug: p.slug,
      gender: normalizeProductGender(p.gender),
      description: p.description,
      descriptionEn: p.descriptionEn,
      basePrice: p.basePrice,
      createdAt: p.createdAt.toISOString(),
      category: p.category,
      vendor: p.vendor,
      images: p.images,
      variants: p.variants,
      colors: Array.from(colorMap.values()),
      availableSizes,
      averageRating,
      reviewCount,
      totalStock,
    };
  });

  if (filters.sort === "rating") {
    mapped.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);
  }

  const ordered = filters.gender
    ? prioritizeByGender(
        mapped,
        filters.gender,
        filters.genderAffinityWeights
      )
    : mapped;

  if (filters.limit && filters.limit > 0) {
    return ordered.slice(0, filters.limit);
  }
  return ordered;
}

export async function queryCatalogPage(
  filters: CatalogFilters = {},
  page = 1,
  pageSize = 6
): Promise<{
  products: ProductCardDTO[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const all = await queryCatalogProducts({ ...filters, limit: undefined });
  const totalCount = all.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    products: all.slice(start, start + pageSize),
    totalCount,
    page: safePage,
    pageSize,
    totalPages,
  };
}
