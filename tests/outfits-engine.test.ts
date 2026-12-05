import crypto from "node:crypto";
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, ProductSize } from "@prisma/client";
import { vendorOutfitCreateSchema } from "../src/lib/validations";
import {
  distributeBundleProRata,
  formatOutfitDTO,
  OUTFIT_QUERY_INCLUDE,
} from "../src/lib/outfits";
import {
  CheckoutBusinessError,
  computeCartQuote,
} from "../src/lib/checkout-engine";
import { roundMoney } from "../src/lib/constants";
import {
  buildHomeFeedPage,
  computeHomeFeedSlice,
} from "../src/lib/home-feed";

const prisma = new PrismaClient();

describe("Outfit Bundles / Shop the Look — Phase 1 Engine", () => {
  const createdOutfitIds: string[] = [];
  const createdProductIds: string[] = [];

  after(async () => {
    for (const id of createdOutfitIds) {
      await prisma.outfit.deleteMany({ where: { id } });
    }
    for (const id of createdProductIds) {
      await prisma.product.deleteMany({ where: { id } });
    }
    await prisma.$disconnect();
  });

  it("enforces 2-6 distinct pieces validation & optional English fields on vendorOutfitCreateSchema", () => {
    const tooFew = vendorOutfitCreateSchema.safeParse({
      title: "طقم من قطعة واحدة",
      imageUrl: "/uploads/look.jpg",
      bundlePrice: 500,
      productIds: ["prod-1"],
    });
    assert.equal(tooFew.success, false);

    const tooMany = vendorOutfitCreateSchema.safeParse({
      title: "طقم سبع قطع",
      imageUrl: "/uploads/look.jpg",
      bundlePrice: 1500,
      productIds: ["p1", "p2", "p3", "p4", "p5", "p6", "p7"],
    });
    assert.equal(tooMany.success, false);

    const duplicates = vendorOutfitCreateSchema.safeParse({
      title: "طقم مكرر",
      imageUrl: "/uploads/look.jpg",
      bundlePrice: 900,
      productIds: ["p1", "p1"],
    });
    assert.equal(duplicates.success, false);

    const validOptionalEnBlank = vendorOutfitCreateSchema.safeParse({
      title: "طقم شتوي متكامل",
      titleEn: "",
      description: "   ",
      descriptionEn: null,
      imageUrl: "/uploads/look.jpg",
      bundlePrice: 1850,
      productIds: ["p1", "p2"],
    });
    assert.equal(validOptionalEnBlank.success, true);
    if (validOptionalEnBlank.success) {
      assert.equal(validOptionalEnBlank.data.titleEn, null);
      assert.equal(validOptionalEnBlank.data.description, null);
      assert.equal(validOptionalEnBlank.data.descriptionEn, null);
    }
  });

  it("distributes bundle price pro-rata cleanly and never yields negative discount when individual <= bundlePrice", () => {
    // Odd prime numbers across qty=3 to test rounding stability
    const pro = distributeBundleProRata({
      items: [{ unitPrice: 333 }, { unitPrice: 333 }, { unitPrice: 334 }],
      bundlePrice: 799,
      bundleQuantity: 3,
    });
    assert.equal(pro.individualUnitSum, 1000);
    assert.equal(pro.effectiveBundleUnitPrice, 799);
    assert.equal(pro.bundleDiscountTotal, 603); // (1000 - 799) * 3
    const sumEffectiveLines = roundMoney(
      pro.effectiveLineTotals.reduce((a, b) => a + b, 0)
    );
    assert.equal(sumEffectiveLines, roundMoney(799 * 3));
    pro.effectiveUnitPrices.forEach((u, idx) => {
      assert.equal(roundMoney(u * 3), pro.effectiveLineTotals[idx]);
    });

    // Individual cheaper than bundlePrice -> never charge more or apply negative discount
    const cheaper = distributeBundleProRata({
      items: [{ unitPrice: 300 }, { unitPrice: 350 }],
      bundlePrice: 800,
      bundleQuantity: 1,
    });
    assert.equal(cheaper.bundleDiscountTotal, 0);
    assert.equal(cheaper.effectiveBundleUnitPrice, 650);
    assert.deepEqual(cheaper.effectiveUnitPrices, [300, 350]);
    assert.deepEqual(cheaper.effectiveLineTotals, [300, 350]);
  });

  it("validates ownership, live isAvailable, quote/checkout parity, cumulative variant stock, tampered bundles, and safe deletion", async () => {
    const cairo = await prisma.vendor.findUnique({
      where: { slug: "cairo-street" },
      select: { id: true },
    });
    const nile = await prisma.vendor.findUnique({
      where: { slug: "nile-basics" },
      select: { id: true },
    });
    const cat = await prisma.category.findFirst({ select: { id: true } });
    assert.ok(cairo && nile && cat);

    const suffix = crypto.randomUUID().slice(0, 6);
    const p1 = await prisma.product.create({
      data: {
        vendorId: cairo.id,
        categoryId: cat.id,
        title: `هودي اختبار الطقم ${suffix}`,
        titleEn: `Test Outfit Hoodie ${suffix}`,
        slug: `test-outfit-hoodie-${suffix}`,
        description: "منتج اختباري للتحقق من قواعد الأطقم والمخزون المشترك",
        basePrice: 1200,
        sizeChartJson: JSON.stringify({ cutType: "OVERSIZED" }),
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.M,
              colorName: "أسود",
              colorHex: "#18181B",
              sku: `TST-OF1-${suffix}-M`,
              stockQuantity: 2,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(p1.id);

    const p2 = await prisma.product.create({
      data: {
        vendorId: cairo.id,
        categoryId: cat.id,
        title: `تيشيرت اختبار الطقم ${suffix}`,
        titleEn: `Test Outfit Tee ${suffix}`,
        slug: `test-outfit-tee-${suffix}`,
        description: "منتج ثاني لاختبار باقة الطقم والخصم التناسبي",
        basePrice: 600,
        sizeChartJson: JSON.stringify({ cutType: "REGULAR" }),
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.L,
              colorName: "أبيض",
              colorHex: "#FAF8F5",
              sku: `TST-OF2-${suffix}-L`,
              stockQuantity: 3,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(p2.id);

    const otherVendorProd = await prisma.product.findFirst({
      where: { vendorId: nile.id, isActive: true },
      select: { id: true },
    });
    assert.ok(otherVendorProd);

    // Cross-vendor product ownership verification matches API enforcement
    const ownedCheck = await prisma.product.findMany({
      where: {
        id: { in: [p1.id, otherVendorProd.id] },
        vendorId: cairo.id,
        isActive: true,
      },
    });
    assert.notEqual(
      ownedCheck.length,
      2,
      "Vendor cannot include another vendor's product inside their outfit"
    );

    const outfit = await prisma.outfit.create({
      data: {
        vendorId: cairo.id,
        slug: `test-bundle-${suffix}`,
        title: `طقم اختبار ${suffix}`,
        titleEn: `Test Bundle ${suffix}`,
        description: "طقم اختباري",
        imageUrl: "/api/brand-svg?kind=lookbook&name=TEST",
        bundlePrice: 1500, // 1200 + 600 = 1800 -> saves 300 (Pro-rata: 1000 & 500)
        isActive: true,
        items: {
          create: [
            { productId: p1.id, sortOrder: 0 },
            { productId: p2.id, sortOrder: 1 },
          ],
        },
      },
      include: OUTFIT_QUERY_INCLUDE,
    });
    createdOutfitIds.push(outfit.id);

    const dtoAvailable = formatOutfitDTO(outfit);
    assert.equal(dtoAvailable.isAvailable, true);
    assert.equal(dtoAvailable.individualTotal, 1800);
    assert.equal(dtoAvailable.savingsAmount, 300);

    const v1 = p1.variants[0]!;
    const v2 = p2.variants[0]!;

    // 1. Quote & Checkout parity with Pro-Rata pricing
    const quoteValid = await computeCartQuote(prisma, {
      governorate: "Cairo",
      strict: false,
      items: [
        {
          variantId: v1.id,
          quantity: 1,
          outfitId: outfit.id,
          bundleGroupKey: `grp-${suffix}`,
        },
        {
          variantId: v2.id,
          quantity: 1,
          outfitId: outfit.id,
          bundleGroupKey: `grp-${suffix}`,
        },
      ],
    });
    const strictCheckoutValid = await computeCartQuote(prisma, {
      governorate: "Cairo",
      strict: true,
      items: [
        {
          variantId: v1.id,
          quantity: 1,
          outfitId: outfit.id,
          bundleGroupKey: `grp-${suffix}`,
        },
        {
          variantId: v2.id,
          quantity: 1,
          outfitId: outfit.id,
          bundleGroupKey: `grp-${suffix}`,
        },
      ],
    });

    assert.equal(quoteValid.subtotalAmount, 1500);
    assert.equal(strictCheckoutValid.subtotalAmount, 1500);
    assert.equal(quoteValid.bundleSavingsTotal, 300);
    assert.equal(strictCheckoutValid.vendorGroups[0]!.outfitBundles.length, 1);

    const qItem1 = strictCheckoutValid.vendorGroups[0]!.items[0]!;
    const qItem2 = strictCheckoutValid.vendorGroups[0]!.items[1]!;
    assert.equal(qItem1.unitPrice, 1000);
    assert.equal(qItem1.originalUnitPrice, 1200);
    assert.equal(qItem2.unitPrice, 500);
    assert.equal(qItem2.originalUnitPrice, 600);
    assert.equal(qItem1.outfitId, outfit.id);
    assert.equal(qItem1.bundleGroupKey, `grp-${suffix}`);

    // 2. Cumulative stock enforcement (v1 stock = 2; standalone 2 + bundle 1 = 3 > 2!)
    await assert.rejects(
      () =>
        computeCartQuote(prisma, {
          governorate: "Cairo",
          strict: true,
          items: [
            { variantId: v1.id, quantity: 2 },
            {
              variantId: v1.id,
              quantity: 1,
              outfitId: outfit.id,
              bundleGroupKey: `grp-oversell-${suffix}`,
            },
            {
              variantId: v2.id,
              quantity: 1,
              outfitId: outfit.id,
              bundleGroupKey: `grp-oversell-${suffix}`,
            },
          ],
        }),
      (err: unknown) =>
        err instanceof CheckoutBusinessError && err.status === 409
    );

    // 3. Tampered / incomplete bundle rejection & quote fallback (no bundle discount)
    await assert.rejects(
      () =>
        computeCartQuote(prisma, {
          governorate: "Cairo",
          strict: true,
          items: [
            {
              variantId: v1.id,
              quantity: 1,
              outfitId: outfit.id,
              bundleGroupKey: `grp-tampered-${suffix}`,
            },
          ],
        }),
      (err: unknown) =>
        err instanceof CheckoutBusinessError && err.status === 400
    );

    const quoteIncomplete = await computeCartQuote(prisma, {
      governorate: "Cairo",
      strict: false,
      items: [
        {
          variantId: v1.id,
          quantity: 1,
          outfitId: outfit.id,
          bundleGroupKey: `grp-tampered-${suffix}`,
        },
      ],
    });
    assert.equal(quoteIncomplete.subtotalAmount, 1200);
    assert.equal(quoteIncomplete.bundleSavingsTotal, 0);
    assert.equal(quoteIncomplete.vendorGroups[0]!.items[0]!.outfitId, null);
    assert.ok(quoteIncomplete.bundleWarnings.length > 0);

    // 4. Shared inventory: zero stock on p1 makes outfit isAvailable = false
    await prisma.productVariant.update({
      where: { id: v1.id },
      data: { stockQuantity: 0 },
    });
    const outOfStockOutfit = await prisma.outfit.findUnique({
      where: { id: outfit.id },
      include: OUTFIT_QUERY_INCLUDE,
    });
    assert.equal(formatOutfitDTO(outOfStockOutfit!).isAvailable, false);

    // Restore stock, then deactivate p1 -> leaves < 2 active items -> isAvailable = false & strict checkout rejects
    await prisma.productVariant.update({
      where: { id: v1.id },
      data: { stockQuantity: 2 },
    });
    await prisma.product.update({
      where: { id: p1.id },
      data: { isActive: false },
    });
    const degradedOutfit = await prisma.outfit.findUnique({
      where: { id: outfit.id },
      include: OUTFIT_QUERY_INCLUDE,
    });
    assert.equal(formatOutfitDTO(degradedOutfit!).isAvailable, false);
    assert.equal(formatOutfitDTO(degradedOutfit!).activePiecesCount, 1);

    await assert.rejects(
      () =>
        computeCartQuote(prisma, {
          governorate: "Cairo",
          strict: true,
          items: [
            {
              variantId: v1.id,
              quantity: 1,
              outfitId: outfit.id,
              bundleGroupKey: `grp-degraded-${suffix}`,
            },
            {
              variantId: v2.id,
              quantity: 1,
              outfitId: outfit.id,
              bundleGroupKey: `grp-degraded-${suffix}`,
            },
          ],
        }),
      (err: unknown) => err instanceof CheckoutBusinessError
    );

    // 5. Deleting outfit does NOT delete underlying products
    await prisma.outfit.delete({ where: { id: outfit.id } });
    const survivingProducts = await prisma.product.findMany({
      where: { id: { in: [p1.id, p2.id] } },
    });
    assert.equal(survivingProducts.length, 2);
  });

  it("interleaves homepage grid cleanly with 0 outfits across multiple pages (12 products per page, zero duplicates)", () => {
    const products = Array.from({ length: 30 }, (_, i) => ({ id: `p-${i + 1}` }));
    const outfits: Array<{ id: string }> = [];

    const p1 = buildHomeFeedPage({ allProducts: products, allOutfits: outfits, requestedPage: 1 });
    const p2 = buildHomeFeedPage({ allProducts: products, allOutfits: outfits, requestedPage: 2 });
    const p3 = buildHomeFeedPage({ allProducts: products, allOutfits: outfits, requestedPage: 3 });

    assert.equal(p1.totalItems, 30);
    assert.equal(p1.totalPages, 3);
    assert.equal(p1.items.length, 12);
    assert.equal(p2.items.length, 12);
    assert.equal(p3.items.length, 6);

    const seenIds = [...p1.items, ...p2.items, ...p3.items].map((x) => x.item.id);
    assert.equal(seenIds.length, 30);
    assert.equal(new Set(seenIds).size, 30);
    assert.ok([...p1.items, ...p2.items, ...p3.items].every((x) => x.kind === "product"));
  });

  it("interleaves 5 outfits across pages (5p+o1+5p+o2, then 5p+o5+6p) with zero duplicates or skipped items", () => {
    const products = Array.from({ length: 31 }, (_, i) => ({ id: `p-${i + 1}` }));
    const outfits = Array.from({ length: 5 }, (_, i) => ({ id: `o-${i + 1}` }));

    const pages = [1, 2, 3].map((requestedPage) =>
      buildHomeFeedPage({ allProducts: products, allOutfits: outfits, requestedPage })
    );

    assert.equal(pages[0]!.totalItems, 36);
    assert.equal(pages[0]!.totalPages, 3);

    // Page 1 & Page 2: 5 products -> Outfit -> 5 products -> Outfit (12 cards each)
    for (const pg of [pages[0]!, pages[1]!]) {
      assert.equal(pg.items.length, 12);
      assert.deepEqual(
        pg.items.map((x) => x.kind),
        [
          "product", "product", "product", "product", "product",
          "outfit",
          "product", "product", "product", "product", "product",
          "outfit",
        ]
      );
    }

    // Page 3: only 1 outfit left -> 5 products -> Outfit -> remaining 6 products (12 cards)
    assert.equal(pages[2]!.items.length, 12);
    assert.deepEqual(
      pages[2]!.items.map((x) => x.kind),
      [
        "product", "product", "product", "product", "product",
        "outfit",
        "product", "product", "product", "product", "product", "product",
      ]
    );

    const allRendered = pages.flatMap((pg) => pg.items);
    const seenProductIds = allRendered.filter((x) => x.kind === "product").map((x) => x.item.id);
    const seenOutfitIds = allRendered.filter((x) => x.kind === "outfit").map((x) => x.item.id);

    assert.equal(seenProductIds.length, 31);
    assert.equal(new Set(seenProductIds).size, 31);
    assert.equal(seenOutfitIds.length, 5);
    assert.equal(new Set(seenOutfitIds).size, 5);
  });

  it("interleaves 6 outfits across 4+ pages matching exact MERSAL catalog counts with zero duplicates", () => {
    const products = Array.from({ length: 64 }, (_, i) => ({ id: `p-${i + 1}` }));
    const outfits = Array.from({ length: 6 }, (_, i) => ({ id: `o-${i + 1}` }));

    const probe = computeHomeFeedSlice({ totalProducts: 64, totalOutfits: 6, requestedPage: 1 });
    assert.equal(probe.totalItems, 70);
    assert.equal(probe.totalPages, 6);

    const pages = Array.from({ length: probe.totalPages }, (_, idx) =>
      buildHomeFeedPage({ allProducts: products, allOutfits: outfits, requestedPage: idx + 1 })
    );

    // Pages 1..3 each carry 2 outfits + 10 products; Pages 4..6 carry 0 outfits + 12/12/10 products
    assert.equal(pages[0]!.outfitsOnPage, 2);
    assert.equal(pages[1]!.outfitsOnPage, 2);
    assert.equal(pages[2]!.outfitsOnPage, 2);
    assert.equal(pages[3]!.outfitsOnPage, 0);
    assert.equal(pages[3]!.items.length, 12);

    const allRendered = pages.flatMap((pg) => pg.items);
    const seenProducts = allRendered.filter((x) => x.kind === "product").map((x) => x.item.id);
    const seenOutfits = allRendered.filter((x) => x.kind === "outfit").map((x) => x.item.id);
    assert.equal(seenProducts.length, 64);
    assert.equal(new Set(seenProducts).size, 64);
    assert.equal(seenOutfits.length, 6);
    assert.equal(new Set(seenOutfits).size, 6);
  });
});
