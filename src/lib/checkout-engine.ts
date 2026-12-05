import type { Prisma, PrismaClient, PromoCode, Vendor } from "@prisma/client";
import {
  getShippingFeeForGovernorate,
  roundMoney,
  type GovernorateKey,
} from "@/lib/constants";
import { distributeBundleProRata } from "@/lib/outfits";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface CartInputItem {
  variantId: string;
  quantity: number;
  outfitId?: string | null;
  bundleGroupKey?: string | null;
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
  originalUnitPrice: number;
  lineTotal: number;
  stockQuantity: number;
  imageUrl: string;
  inStock: boolean;
  outfitId: string | null;
  bundleGroupKey: string | null;
}

export interface QuotedOutfitBundle {
  bundleGroupKey: string;
  outfitId: string;
  outfitSlug: string;
  title: string;
  titleEn: string | null;
  imageUrl: string;
  bundlePrice: number;
  individualTotal: number;
  effectiveTotal: number;
  savingsAmount: number;
  quantity: number;
  items: QuotedLineItem[];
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
  outfitBundles: QuotedOutfitBundle[];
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
  bundleSavingsTotal: number;
  totalAmount: number;
  promoApplied: {
    code: string;
    discountType: string;
    discountValue: number;
    vendorName: string | null;
  } | null;
  appliedPromoMeta?: {
    id: string;
    maxUses: number | null;
  } | null;
  promoError: string | null;
  hasStockIssues: boolean;
  stockIssues: string[];
  bundleWarnings: string[];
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

  const positiveItems = params.items.filter((i) => i.quantity > 0);
  if (positiveItems.length === 0) {
    if (strict) {
      throw new CheckoutBusinessError(
        isEn ? "Cart is empty — add items first" : "السلة فارغة — أضف منتجات أولاً",
        400
      );
    }
    return {
      governorate: params.governorate,
      vendorGroups: [],
      subtotalAmount: 0,
      shippingTotal: 0,
      discountAmount: 0,
      bundleSavingsTotal: 0,
      totalAmount: 0,
      promoApplied: null,
      promoError: null,
      hasStockIssues: false,
      stockIssues: [],
      bundleWarnings: [],
      missingVariantIds: [],
    };
  }

  // Partition cart into standalone items vs bundle groups (keyed by bundleGroupKey)
  const standaloneQtyByVariant = new Map<string, number>();
  const bundleGroupsInput = new Map<
    string,
    {
      bundleGroupKey: string;
      outfitId: string;
      linesByVariant: Map<string, number>;
    }
  >();

  for (const item of positiveItems) {
    const hasOutfitId = Boolean(item.outfitId && item.outfitId.trim().length > 0);
    const hasBundleKey = Boolean(
      item.bundleGroupKey && item.bundleGroupKey.trim().length > 0
    );

    if (hasOutfitId !== hasBundleKey) {
      if (strict) {
        throw new CheckoutBusinessError(
          isEn ? "Incomplete outfit bundle metadata" : "بيانات الطقم غير مكتملة",
          400
        );
      }
      standaloneQtyByVariant.set(
        item.variantId,
        (standaloneQtyByVariant.get(item.variantId) ?? 0) + item.quantity
      );
      continue;
    }

    if (hasOutfitId && hasBundleKey) {
      const groupKey = item.bundleGroupKey!.trim();
      const outfitId = item.outfitId!.trim();
      const existing = bundleGroupsInput.get(groupKey);
      if (existing) {
        if (existing.outfitId !== outfitId) {
          if (strict) {
            throw new CheckoutBusinessError(
              isEn
                ? "Mismatched outfit reference in bundle group"
                : "تعارض في معرف الطقم داخل مجموعة السلة",
              400
            );
          }
          standaloneQtyByVariant.set(
            item.variantId,
            (standaloneQtyByVariant.get(item.variantId) ?? 0) + item.quantity
          );
          continue;
        }
        existing.linesByVariant.set(
          item.variantId,
          (existing.linesByVariant.get(item.variantId) ?? 0) + item.quantity
        );
      } else {
        const linesByVariant = new Map<string, number>();
        linesByVariant.set(item.variantId, item.quantity);
        bundleGroupsInput.set(groupKey, {
          bundleGroupKey: groupKey,
          outfitId,
          linesByVariant,
        });
      }
    } else {
      standaloneQtyByVariant.set(
        item.variantId,
        (standaloneQtyByVariant.get(item.variantId) ?? 0) + item.quantity
      );
    }
  }

  // Cumulative requested quantity per variantId across standalone + ALL bundles
  const totalQtyByVariant = new Map<string, number>();
  for (const [vid, q] of standaloneQtyByVariant.entries()) {
    totalQtyByVariant.set(vid, (totalQtyByVariant.get(vid) ?? 0) + q);
  }
  for (const bg of bundleGroupsInput.values()) {
    for (const [vid, q] of bg.linesByVariant.entries()) {
      totalQtyByVariant.set(vid, (totalQtyByVariant.get(vid) ?? 0) + q);
    }
  }

  const allVariantIds = Array.from(totalQtyByVariant.keys());
  const variants = await db.productVariant.findMany({
    where: { id: { in: allVariantIds } },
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

  const outfitIds = Array.from(
    new Set(Array.from(bundleGroupsInput.values()).map((g) => g.outfitId))
  );
  const outfits =
    outfitIds.length > 0
      ? await db.outfit.findMany({
          where: { id: { in: outfitIds } },
          include: {
            vendor: true,
            items: {
              orderBy: { sortOrder: "asc" },
              include: {
                product: {
                  select: { id: true, isActive: true, vendorId: true },
                },
              },
            },
          },
        })
      : [];
  const outfitMap = new Map(outfits.map((o) => [o.id, o]));

  const stockIssues: string[] = [];
  const bundleWarnings: string[] = [];
  const missingVariantIds: string[] = [];

  type GroupAccumulator = {
    vendor: Vendor;
    items: QuotedLineItem[];
    outfitBundles: QuotedOutfitBundle[];
    subtotal: number;
  };
  const groupsByVendor = new Map<string, GroupAccumulator>();

  function ensureVendorAcc(vendor: Vendor): GroupAccumulator {
    const existing = groupsByVendor.get(vendor.id);
    if (existing) return existing;
    const acc: GroupAccumulator = {
      vendor,
      items: [],
      outfitBundles: [],
      subtotal: 0,
    };
    groupsByVendor.set(vendor.id, acc);
    return acc;
  }

  function dissolveGroupToStandalone(
    entries: { variantId: string; quantity: number }[]
  ) {
    for (const entry of entries) {
      standaloneQtyByVariant.set(
        entry.variantId,
        (standaloneQtyByVariant.get(entry.variantId) ?? 0) + entry.quantity
      );
    }
  }

  let bundleSavingsTotal = 0;

  // 1. Validate & price every outfit bundle group strictly from DB
  for (const bg of bundleGroupsInput.values()) {
    const entries = Array.from(bg.linesByVariant.entries()).map(
      ([variantId, quantity]) => ({ variantId, quantity })
    );

    // Check variant existence & active product/vendor first
    const validEntries: {
      variantId: string;
      quantity: number;
      variant: NonNullable<ReturnType<typeof variantMap.get>>;
    }[] = [];
    let hasInvalidVariant = false;

    for (const entry of entries) {
      const variant = variantMap.get(entry.variantId);
      if (!variant) {
        hasInvalidVariant = true;
        const msg = isEn
          ? "One of the selected outfit pieces is no longer available"
          : "إحدى قطع الطقم المختارة لم تعد متوفرة";
        if (strict) throw new CheckoutBusinessError(msg, 400);
        stockIssues.push(msg);
        missingVariantIds.push(entry.variantId);
        continue;
      }
      if (!variant.product.isActive || variant.product.vendor.status !== "APPROVED") {
        hasInvalidVariant = true;
        const prodName = isEn
          ? variant.product.titleEn?.trim() || variant.product.title
          : variant.product.title;
        const msg = isEn
          ? `"${prodName}" in the outfit is currently unavailable`
          : `القطعة "${variant.product.title}" ضمن الطقم غير متاحة حالياً`;
        if (strict) throw new CheckoutBusinessError(msg, 400);
        stockIssues.push(msg);
        missingVariantIds.push(entry.variantId);
        continue;
      }
      validEntries.push({ ...entry, variant });
    }

    const outfit = outfitMap.get(bg.outfitId);
    const activeOutfitItems = outfit
      ? outfit.items.filter(
          (i) => i.product.isActive && i.product.vendorId === outfit.vendorId
        )
      : [];

    const outfitStructurallyValid =
      Boolean(outfit) &&
      outfit!.isActive &&
      outfit!.vendor.status === "APPROVED" &&
      activeOutfitItems.length >= 2 &&
      activeOutfitItems.length === outfit!.items.length &&
      !hasInvalidVariant;

    let matchesExactProductSet = false;
    let uniformQtyValid = false;
    const bundleQty = validEntries[0]?.quantity ?? 1;

    if (outfitStructurallyValid && validEntries.length === activeOutfitItems.length) {
      const requiredProductIds = new Set(
        activeOutfitItems.map((i) => i.productId)
      );
      const selectedProductIds = new Set<string>();
      let allMatchVendorAndSet = true;
      for (const ve of validEntries) {
        if (
          ve.variant.product.vendorId !== outfit!.vendorId ||
          !requiredProductIds.has(ve.variant.productId) ||
          selectedProductIds.has(ve.variant.productId)
        ) {
          allMatchVendorAndSet = false;
          break;
        }
        selectedProductIds.add(ve.variant.productId);
      }
      matchesExactProductSet =
        allMatchVendorAndSet && selectedProductIds.size === requiredProductIds.size;
      uniformQtyValid =
        bundleQty >= 1 && validEntries.every((ve) => ve.quantity === bundleQty);
    }

    if (!outfitStructurallyValid || !matchesExactProductSet || !uniformQtyValid) {
      const msg = isEn
        ? "Outfit bundle is incomplete or no longer active — priced at individual item rates"
        : "بيانات الطقم غير مكتملة أو لم يعد متاحاً بالباقة — تم التحويل للتسعير الفردي";
      if (strict) {
        throw new CheckoutBusinessError(
          isEn
            ? "Outfit bundle is incomplete or no longer available"
            : "بيانات الطقم غير مكتملة أو لم يعد متاحاً بالباقة",
          400
        );
      }
      bundleWarnings.push(msg);
      dissolveGroupToStandalone(
        validEntries.map((v) => ({
          variantId: v.variantId,
          quantity: v.quantity,
        }))
      );
      continue;
    }

    // Order entries according to outfit sortOrder cleanly
    const sortRankByProdId = new Map(
      outfit!.items.map((item, idx) => [item.productId, item.sortOrder ?? idx])
    );
    validEntries.sort(
      (a, b) =>
        (sortRankByProdId.get(a.variant.productId) ?? 0) -
        (sortRankByProdId.get(b.variant.productId) ?? 0)
    );

    // Check cumulative stock for each piece in this bundle
    for (const ve of validEntries) {
      const cumulativeReq = totalQtyByVariant.get(ve.variantId) ?? ve.quantity;
      if (ve.variant.stockQuantity < cumulativeReq) {
        const prodName = isEn
          ? ve.variant.product.titleEn?.trim() || ve.variant.product.title
          : ve.variant.product.title;
        const msg = isEn
          ? ve.variant.stockQuantity === 0
            ? `"${prodName}" (${ve.variant.colorName} - ${ve.variant.size}) is out of stock`
            : `Requested quantity (${cumulativeReq}) for "${prodName}" (${ve.variant.colorName} - ${ve.variant.size}) exceeds available stock (${ve.variant.stockQuantity})`
          : ve.variant.stockQuantity === 0
          ? `نفدت كمية المنتج "${ve.variant.product.title}" (${ve.variant.colorName} - ${ve.variant.size})`
          : `الكمية المطلوبة (${cumulativeReq}) من "${ve.variant.product.title}" (${ve.variant.colorName} - ${ve.variant.size}) غير متوفرة. المتاح حالياً: ${ve.variant.stockQuantity}`;
        if (strict) throw new CheckoutBusinessError(msg, 409);
        if (!stockIssues.includes(msg)) stockIssues.push(msg);
      }
    }

    const originalUnits = validEntries.map((ve) => ({
      unitPrice: roundMoney(ve.variant.priceOverride ?? ve.variant.product.basePrice),
    }));
    const proRata = distributeBundleProRata({
      items: originalUnits,
      bundlePrice: outfit!.bundlePrice,
      bundleQuantity: bundleQty,
    });

    const acc = ensureVendorAcc(outfit!.vendor);
    const bundleQuotedItems: QuotedLineItem[] = [];

    validEntries.forEach((ve, idx) => {
      const { variant } = ve;
      const { product } = variant;
      const cumulativeReq = totalQtyByVariant.get(variant.id) ?? ve.quantity;
      const inStock = variant.stockQuantity >= cumulativeReq;
      const origPrice = originalUnits[idx]!.unitPrice;
      const effUnitPrice = proRata.effectiveUnitPrices[idx]!;
      const effLineTotal = proRata.effectiveLineTotals[idx]!;
      const imageUrl =
        variant.images[0]?.imageUrl ??
        product.images[0]?.imageUrl ??
        `/api/garment-svg?type=tee&color=${encodeURIComponent(variant.colorHex)}`;

      const quoted: QuotedLineItem = {
        variantId: variant.id,
        productId: product.id,
        productTitle: product.title,
        productTitleEn: product.titleEn ?? null,
        productSlug: product.slug,
        size: variant.size,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        sku: variant.sku,
        quantity: ve.quantity,
        unitPrice: effUnitPrice,
        originalUnitPrice: origPrice,
        lineTotal: effLineTotal,
        stockQuantity: variant.stockQuantity,
        imageUrl,
        inStock,
        outfitId: outfit!.id,
        bundleGroupKey: bg.bundleGroupKey,
      };
      acc.items.push(quoted);
      bundleQuotedItems.push(quoted);
      acc.subtotal = roundMoney(acc.subtotal + effLineTotal);
    });

    const individualLineTotal = roundMoney(proRata.individualUnitSum * bundleQty);
    const effectiveLineTotal = roundMoney(
      proRata.effectiveBundleUnitPrice * bundleQty
    );
    bundleSavingsTotal = roundMoney(
      bundleSavingsTotal + proRata.bundleDiscountTotal
    );

    acc.outfitBundles.push({
      bundleGroupKey: bg.bundleGroupKey,
      outfitId: outfit!.id,
      outfitSlug: outfit!.slug,
      title: outfit!.title,
      titleEn: outfit!.titleEn,
      imageUrl: outfit!.imageUrl,
      bundlePrice: roundMoney(outfit!.bundlePrice),
      individualTotal: individualLineTotal,
      effectiveTotal: effectiveLineTotal,
      savingsAmount: proRata.bundleDiscountTotal,
      quantity: bundleQty,
      items: bundleQuotedItems,
    });
  }

  // 2. Process all standalone items (including any dissolved invalid bundles)
  for (const [variantId, quantity] of standaloneQtyByVariant.entries()) {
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

    const cumulativeReq = totalQtyByVariant.get(variantId) ?? quantity;
    const inStock = variant.stockQuantity >= cumulativeReq;
    if (!inStock) {
      const msg = isEn
        ? variant.stockQuantity === 0
          ? `"${prodName}" (${variant.colorName} - ${variant.size}) is out of stock`
          : `Requested quantity (${cumulativeReq}) for "${prodName}" (${variant.colorName} - ${variant.size}) is unavailable. Available: ${variant.stockQuantity}`
        : variant.stockQuantity === 0
        ? `نفدت كمية المنتج "${product.title}" (${variant.colorName} - ${variant.size})`
        : `الكمية المطلوبة (${cumulativeReq}) من "${product.title}" (${variant.colorName} - ${variant.size}) غير متوفرة. المتاح حالياً: ${variant.stockQuantity}`;
      if (strict) throw new CheckoutBusinessError(msg, 409);
      if (!stockIssues.includes(msg)) stockIssues.push(msg);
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
      originalUnitPrice: unitPrice,
      lineTotal,
      stockQuantity: variant.stockQuantity,
      imageUrl,
      inStock,
      outfitId: null,
      bundleGroupKey: null,
    };

    const acc = ensureVendorAcc(vendor);
    acc.items.push(line);
    acc.subtotal = roundMoney(acc.subtotal + lineTotal);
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
      outfitBundles: g.outfitBundles,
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
  let appliedPromoMeta: CartQuoteResult["appliedPromoMeta"] = null;
  let promoError: string | null = null;

  const trimmedCode = params.promoCode?.trim().toUpperCase();
  if (trimmedCode) {
    const promo: (PromoCode & { vendor: Vendor | null }) | null =
      await db.promoCode.findUnique({
        where: { code: trimmedCode },
        include: { vendor: true },
      });

    const isExhausted =
      promo !== null &&
      promo.maxUses !== null &&
      promo.usedCount >= promo.maxUses;

    if (!promo || !promo.isActive || isExhausted) {
      promoError = isEn
        ? isExhausted
          ? "Promo code has reached its usage limit"
          : "Promo code is invalid or expired"
        : isExhausted
          ? "كود الخصم وصل للحد الأقصى للاستخدام"
          : "كود الخصم غير صالح أو منتهي الصلاحية";
      if (strict) {
        throw new CheckoutBusinessError(promoError, isExhausted ? 409 : 400);
      }
    } else if (promo.vendorId === null) {
      if (subtotalAmount < promo.minOrderValue) {
        promoError = isEn
          ? `Minimum order for code ${promo.code} is ${promo.minOrderValue} EGP`
          : `الحد الأدنى لتفعيل الكود ${promo.code} هو ${promo.minOrderValue} ج.م`;
        if (strict) throw new CheckoutBusinessError(promoError, 400);
      } else {
        discountAmount =
          promo.discountType === "PERCENT"
            ? roundMoney(
                Math.min(
                  subtotalAmount,
                  subtotalAmount * (Math.min(100, promo.discountValue) / 100)
                )
              )
            : roundMoney(Math.min(promo.discountValue, subtotalAmount));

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
        appliedPromoMeta = {
          id: promo.id,
          maxUses: promo.maxUses,
        };
      }
    } else {
      const targetGroup = vendorGroups.find(
        (g) => g.vendor.id === promo.vendorId
      );
      const targetStoreName = isEn
        ? targetGroup?.vendor.storeNameEn?.trim() ||
          promo.vendor?.storeNameEn?.trim() ||
          promo.vendor?.storeName ||
          "this brand"
        : targetGroup?.vendor.storeName || promo.vendor?.storeName || "البراند";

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
            ? roundMoney(
                Math.min(
                  targetGroup.subtotal,
                  targetGroup.subtotal *
                    (Math.min(100, promo.discountValue) / 100)
                )
              )
            : roundMoney(Math.min(promo.discountValue, targetGroup.subtotal));

        targetGroup.discountAllocated = brandDiscount;
        discountAmount = brandDiscount;

        promoApplied = {
          code: promo.code,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          vendorName: targetStoreName,
        };
        appliedPromoMeta = {
          id: promo.id,
          maxUses: promo.maxUses,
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
    bundleSavingsTotal,
    totalAmount,
    promoApplied,
    appliedPromoMeta,
    promoError,
    hasStockIssues: stockIssues.length > 0,
    stockIssues,
    bundleWarnings,
    missingVariantIds: Array.from(new Set(missingVariantIds)),
  };
}
