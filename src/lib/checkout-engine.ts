import type { Prisma, PrismaClient, PromoCode, Vendor } from "@prisma/client";
import {
  getShippingFeeForGovernorate,
  roundMoney,
  type GovernorateKey,
} from "@/lib/constants";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface CartInputItem {
  variantId: string;
  quantity: number;
}

export interface QuotedLineItem {
  variantId: string;
  productId: string;
  productTitle: string;
  productTitleEn: string | null;
  productSlug: string;
  size: string;
  colorName: string;
  colorHex: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  stockQuantity: number;
  imageUrl: string;
  inStock: boolean;
}

export interface QuotedVendorGroup {
  vendor: {
    id: string;
    storeName: string;
    storeNameEn: string | null;
    slug: string;
    logoUrl: string;
    commissionRate: number;
    freeShippingThreshold: number | null;
    isVerified: boolean;
  };
  items: QuotedLineItem[];
  subtotal: number;
  baseShippingFee: number;
  shippingFee: number;
  freeShippingQualified: boolean;
  amountToFreeShipping: number;
  discountAllocated: number;
  commissionAmount: number;
  netPayout: number;
}

export interface CartQuoteResult {
  governorate: GovernorateKey;
  vendorGroups: QuotedVendorGroup[];
  subtotalAmount: number;
  shippingTotal: number;
  discountAmount: number;
  totalAmount: number;
  promoApplied: {
    code: string;
    discountType: string;
    discountValue: number;
    vendorName: string | null;
  } | null;
  promoError: string | null;
  hasStockIssues: boolean;
  stockIssues: string[];
  missingVariantIds: string[];
}

export class CheckoutBusinessError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function computeCartQuote(
  db: DbClient,
  params: {
    items: CartInputItem[];
    governorate: GovernorateKey;
    promoCode?: string;
    strict?: boolean;
    locale?: "ar" | "en";
  }
): Promise<CartQuoteResult> {
  const strict = params.strict ?? false;
  const isEn = params.locale === "en";

  // Merge duplicate variantIds safely
  const qtyByVariant = new Map<string, number>();
  for (const item of params.items) {
    if (item.quantity <= 0) continue;
    qtyByVariant.set(
      item.variantId,
      (qtyByVariant.get(item.variantId) ?? 0) + item.quantity
    );
  }

  const variantIds = Array.from(qtyByVariant.keys());
  if (variantIds.length === 0) {
    if (strict) {
      throw new CheckoutBusinessError("السلة فارغة — أضف منتجات أولاً", 400);
    }
    return {
      governorate: params.governorate,
      vendorGroups: [],
      subtotalAmount: 0,
      shippingTotal: 0,
      discountAmount: 0,
      totalAmount: 0,
      promoApplied: null,
      promoError: null,
      hasStockIssues: false,
      stockIssues: [],
      missingVariantIds: [],
    };
  }

  const variants = await db.productVariant.findMany({
    where: { id: { in: variantIds } },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      product: {
        include: {
          images: { orderBy: { sortOrder: "asc" } },
          vendor: true,
        },
      },
    },
  });

  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const stockIssues: string[] = [];
  const missingVariantIds: string[] = [];

  type GroupAccumulator = {
    vendor: Vendor;
    items: QuotedLineItem[];
    subtotal: number;
  };
  const groupsByVendor = new Map<string, GroupAccumulator>();

  for (const [variantId, quantity] of qtyByVariant.entries()) {
    const variant = variantMap.get(variantId);

    if (!variant) {
      const msg = isEn
        ? "One of the selected items is no longer available"
        : "أحد المنتجات المختارة لم يعد متوفراً في المتجر";
      if (strict) throw new CheckoutBusinessError(msg, 400);
      stockIssues.push(msg);
      missingVariantIds.push(variantId);
      continue;
    }

    const { product } = variant;
    const { vendor } = product;
    const prodName = isEn
      ? product.titleEn?.trim() || product.title
      : product.title;

    if (!product.isActive || vendor.status !== "APPROVED") {
      const msg = isEn
        ? `"${prodName}" is currently unavailable`
        : `المنتج "${product.title}" غير متاح حالياً للطلب`;
      if (strict) throw new CheckoutBusinessError(msg, 400);
      stockIssues.push(msg);
      missingVariantIds.push(variantId);
      continue;
    }

    const inStock = variant.stockQuantity >= quantity;
    if (!inStock) {
      const msg = isEn
        ? variant.stockQuantity === 0
          ? `"${prodName}" (${variant.colorName} - ${variant.size}) is out of stock`
          : `Requested quantity for "${prodName}" (${variant.colorName} - ${variant.size}) is unavailable. Available: ${variant.stockQuantity}`
        : variant.stockQuantity === 0
          ? `نفدت كمية المنتج "${product.title}" (${variant.colorName} - ${variant.size})`
          : `الكمية المطلوبة من "${product.title}" (${variant.colorName} - ${variant.size}) غير متوفرة. المتاح حالياً: ${variant.stockQuantity}`;
      if (strict) throw new CheckoutBusinessError(msg, 400);
      stockIssues.push(msg);
    }

    const unitPrice = roundMoney(variant.priceOverride ?? product.basePrice);
    const lineTotal = roundMoney(unitPrice * quantity);
    const imageUrl =
      variant.images[0]?.imageUrl ??
      product.images[0]?.imageUrl ??
      `/api/garment-svg?type=tee&color=${encodeURIComponent(variant.colorHex)}`;

    const line: QuotedLineItem = {
      variantId: variant.id,
      productId: product.id,
      productTitle: product.title,
      productTitleEn: product.titleEn ?? null,
      productSlug: product.slug,
      size: variant.size,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      sku: variant.sku,
      quantity,
      unitPrice,
      lineTotal,
      stockQuantity: variant.stockQuantity,
      imageUrl,
      inStock,
    };

    const existingGroup = groupsByVendor.get(vendor.id);
    if (existingGroup) {
      existingGroup.items.push(line);
      existingGroup.subtotal = roundMoney(existingGroup.subtotal + lineTotal);
    } else {
      groupsByVendor.set(vendor.id, {
        vendor,
        items: [line],
        subtotal: lineTotal,
      });
    }
  }

  const baseShippingFee = getShippingFeeForGovernorate(params.governorate);
  const vendorGroups: QuotedVendorGroup[] = Array.from(
    groupsByVendor.values()
  ).map((g) => {
    const threshold = g.vendor.freeShippingThreshold;
    const freeShippingQualified = threshold !== null && g.subtotal >= threshold;
    const shippingFee = freeShippingQualified ? 0 : baseShippingFee;
    const amountToFreeShipping =
      threshold !== null && !freeShippingQualified
        ? roundMoney(threshold - g.subtotal)
        : 0;
    const commissionAmount = roundMoney(
      g.subtotal * (g.vendor.commissionRate / 100)
    );
    const netPayout = roundMoney(g.subtotal - commissionAmount);

    return {
      vendor: {
        id: g.vendor.id,
        storeName: g.vendor.storeName,
        storeNameEn: g.vendor.storeNameEn ?? null,
        slug: g.vendor.slug,
        logoUrl: g.vendor.logoUrl,
        commissionRate: g.vendor.commissionRate,
        freeShippingThreshold: g.vendor.freeShippingThreshold,
        isVerified: g.vendor.isVerified,
      },
      items: g.items,
      subtotal: g.subtotal,
      baseShippingFee,
      shippingFee,
      freeShippingQualified,
      amountToFreeShipping,
      discountAllocated: 0,
      commissionAmount,
      netPayout,
    };
  });

  const subtotalAmount = roundMoney(
    vendorGroups.reduce((sum, g) => sum + g.subtotal, 0)
  );
  const shippingTotal = roundMoney(
    vendorGroups.reduce((sum, g) => sum + g.shippingFee, 0)
  );

  let discountAmount = 0;
  let promoApplied: CartQuoteResult["promoApplied"] = null;
  let promoError: string | null = null;

  const trimmedCode = params.promoCode?.trim().toUpperCase();
  if (trimmedCode) {
    const promo: (PromoCode & { vendor: Vendor | null }) | null =
      await db.promoCode.findUnique({
        where: { code: trimmedCode },
        include: { vendor: true },
      });

    if (!promo || !promo.isActive) {
      promoError = isEn
        ? "Promo code is invalid or expired"
        : "كود الخصم غير صالح أو منتهي الصلاحية";
      if (strict) throw new CheckoutBusinessError(promoError, 400);
    } else if (promo.vendorId === null) {
      if (subtotalAmount < promo.minOrderValue) {
        promoError = isEn
          ? `Minimum order for code ${promo.code} is ${promo.minOrderValue} EGP`
          : `الحد الأدنى لتفعيل الكود ${promo.code} هو ${promo.minOrderValue} ج.م`;
        if (strict) throw new CheckoutBusinessError(promoError, 400);
      } else {
        discountAmount =
          promo.discountType === "PERCENT"
            ? roundMoney(subtotalAmount * (promo.discountValue / 100))
            : roundMoney(Math.min(promo.discountValue, subtotalAmount));

        // Proportional allocation across vendor sub-orders
        let allocatedSoFar = 0;
        vendorGroups.forEach((group, idx) => {
          if (idx === vendorGroups.length - 1) {
            group.discountAllocated = roundMoney(discountAmount - allocatedSoFar);
          } else {
            const share =
              subtotalAmount > 0
                ? roundMoney((group.subtotal / subtotalAmount) * discountAmount)
                : 0;
            group.discountAllocated = share;
            allocatedSoFar = roundMoney(allocatedSoFar + share);
          }
        });

        promoApplied = {
          code: promo.code,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          vendorName: null,
        };
      }
    } else {
      const targetGroup = vendorGroups.find(
        (g) => g.vendor.id === promo.vendorId
      );
      const targetStoreName = isEn
        ? (targetGroup?.vendor.storeNameEn?.trim() ||
            promo.vendor?.storeNameEn?.trim() ||
            promo.vendor?.storeName ||
            "this brand")
        : (targetGroup?.vendor.storeName || promo.vendor?.storeName || "البراند");

      if (!targetGroup) {
        promoError = isEn
          ? `Code ${promo.code} only applies to "${targetStoreName}" products`
          : `كود ${promo.code} مخصص لمنتجات براند "${promo.vendor?.storeName ?? "البراند"}" فقط`;
        if (strict) throw new CheckoutBusinessError(promoError, 400);
      } else if (targetGroup.subtotal < promo.minOrderValue) {
        promoError = isEn
          ? `Minimum subtotal for code ${promo.code} is ${promo.minOrderValue} EGP on ${targetStoreName} items`
          : `الحد الأدنى لتفعيل كود ${promo.code} هو ${promo.minOrderValue} ج.م من منتجات ${targetGroup.vendor.storeName}`;
        if (strict) throw new CheckoutBusinessError(promoError, 400);
      } else {
        const brandDiscount =
          promo.discountType === "PERCENT"
            ? roundMoney(targetGroup.subtotal * (promo.discountValue / 100))
            : roundMoney(Math.min(promo.discountValue, targetGroup.subtotal));

        targetGroup.discountAllocated = brandDiscount;
        discountAmount = brandDiscount;

        promoApplied = {
          code: promo.code,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          vendorName: targetStoreName,
        };
      }
    }
  }

  const totalAmount = roundMoney(
    Math.max(0, subtotalAmount + shippingTotal - discountAmount)
  );

  return {
    governorate: params.governorate,
    vendorGroups,
    subtotalAmount,
    shippingTotal,
    discountAmount,
    totalAmount,
    promoApplied,
    promoError,
    hasStockIssues: stockIssues.length > 0,
    stockIssues,
    missingVariantIds,
  };
}
