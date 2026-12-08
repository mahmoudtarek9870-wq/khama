import { NextRequest, NextResponse } from "next/server";
import type { ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { queryCatalogProducts } from "@/lib/catalog";
import { buildGarmentImageUrl } from "@/lib/garment-svg";
import { PRODUCT_SIZES } from "@/lib/constants";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { generateAsciiSlug } from "@/lib/slugs";
import {
  MAX_AFFINITY_HEADER_BYTES,
  parseAffinityPayload,
} from "@/lib/ranking/VisitorAffinityTracker";
import {
  assertVendorCanPublish,
} from "@/lib/vendor-onboarding";
import {
  parseGenderPreferenceQuery,
  vendorProductCreateSchema,
} from "@/lib/validations";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const genderCheck = parseGenderPreferenceQuery(searchParams.get("gender"));
    if (!genderCheck.ok) {
      return NextResponse.json({ error: genderCheck.error }, { status: 400 });
    }
    const gender = genderCheck.gender;

    const q = searchParams.get("q") || undefined;
    const catParam = searchParams.get("category");
    const brandParam = searchParams.get("brand");
    const sizeParam = searchParams.get("size");
    const colorParam = searchParams.get("color");
    const minPriceParam = searchParams.get("minPrice");
    const maxPriceParam = searchParams.get("maxPrice");
    const sortParam = searchParams.get("sort");
    const limitParam = searchParams.get("limit");

    const categories = catParam
      ? catParam.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;
    const brands = brandParam
      ? brandParam.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;
    const sizes = sizeParam
      ? (sizeParam
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => PRODUCT_SIZES.includes(s as ProductSize)) as ProductSize[])
      : undefined;
    const colors = colorParam
      ? colorParam.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const minPrice =
      minPriceParam && Number.isFinite(Number(minPriceParam))
        ? Number(minPriceParam)
        : undefined;
    const maxPrice =
      maxPriceParam && Number.isFinite(Number(maxPriceParam))
        ? Number(maxPriceParam)
        : undefined;
    const rawLimit =
      limitParam && Number.isFinite(Number(limitParam))
        ? Number(limitParam)
        : undefined;
    const limit =
      rawLimit && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : undefined;

    const sort =
      sortParam === "price_asc" ||
      sortParam === "price_desc" ||
      sortParam === "rating"
        ? sortParam
        : "newest";

    const rawAffinityHeader = request.headers.get("x-mersal-affinity");
    const boundedAffinity =
      rawAffinityHeader && rawAffinityHeader.length <= MAX_AFFINITY_HEADER_BYTES
        ? parseAffinityPayload(rawAffinityHeader)
        : null;

    const products = await queryCatalogProducts({
      q,
      categories,
      brands,
      sizes,
      colors,
      gender,
      genderAffinityWeights: boundedAffinity?.gender_weights,
      minPrice,
      maxPrice,
      sort,
      limit,
    });

    return NextResponse.json(
      { products },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          Vary: "x-mersal-affinity",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل المنتجات حالياً" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession({ requireApproved: true });
    if (!auth.user) return auth.errorResponse;
    const vendor = auth.vendor;

    const onboardingGateError = await assertVendorCanPublish(vendor.id);
    if (onboardingGateError) return onboardingGateError;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = vendorProductCreateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات المنتج غير مكتملة" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const category = await prisma.category.findUnique({
      where: { id: data.categoryId },
    });
    if (!category) {
      return NextResponse.json(
        { error: "القسم المحدد غير موجود" },
        { status: 400 }
      );
    }

    const slug = generateAsciiSlug({
      englishText: data.titleEn,
      primaryText: data.title,
      fallbackPrefix: category.slug || "product",
    });

    const defaultSizeChartObj = {
      cutType: data.cutType ?? "REGULAR",
      unit: "سم",
      headers: ["المقاس", "عرض الصدر", "الطول الكلي", "عرض الكتف"],
      rows: [
        ["S", "108", "68", "50"],
        ["M", "114", "71", "52"],
        ["L", "120", "74", "54"],
        ["XL", "126", "77", "56"],
      ],
    };

    let resolvedSizeChartJson = JSON.stringify(defaultSizeChartObj);
    if (data.sizeChartJson) {
      try {
        const parsedChart = JSON.parse(data.sizeChartJson) as unknown;
        if (
          parsedChart &&
          typeof parsedChart === "object" &&
          !Array.isArray(parsedChart)
        ) {
          resolvedSizeChartJson = JSON.stringify({
            ...(parsedChart as Record<string, unknown>),
            ...(data.cutType ? { cutType: data.cutType } : {}),
          });
        }
      } catch {
        resolvedSizeChartJson = JSON.stringify(defaultSizeChartObj);
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          vendorId: vendor.id,
          categoryId: data.categoryId,
          gender: data.gender ?? "UNISEX",
          title: data.title,
          titleEn: data.titleEn ?? null,
          slug,
          description: data.description,
          descriptionEn: data.descriptionEn ?? null,
          basePrice: data.basePrice,
          sizeChartJson: resolvedSizeChartJson,
          isActive: true,
        },
      });

      const sharedImage =
        data.imageUrls?.[0] ||
        data.variants[0]?.imageUrl ||
        buildGarmentImageUrl({
          type: "tee",
          colorHex: data.variants[0]?.colorHex ?? "#18181B",
          brand: vendor.storeName,
          badge: "NEW DROP",
        });

      await tx.productImage.create({
        data: {
          productId: product.id,
          variantId: null,
          imageUrl: sharedImage,
          sortOrder: 0,
        },
      });

      if (data.imageUrls && data.imageUrls.length > 1) {
        for (let i = 1; i < data.imageUrls.length; i++) {
          await tx.productImage.create({
            data: {
              productId: product.id,
              variantId: null,
              imageUrl: data.imageUrls[i]!,
              sortOrder: i,
            },
          });
        }
      }

      for (const [idx, v] of data.variants.entries()) {
        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            size: v.size,
            colorName: v.colorName,
            colorHex: v.colorHex,
            sku: v.sku,
            stockQuantity: v.stockQuantity,
            priceOverride: v.priceOverride ?? null,
          },
        });

        const variantImg =
          v.imageUrl ||
          data.imageUrls?.[0] ||
          buildGarmentImageUrl({
            type: "tee",
            colorHex: v.colorHex,
            brand: vendor.storeName,
            badge: "NEW DROP",
          });

        await tx.productImage.create({
          data: {
            productId: product.id,
            variantId: variant.id,
            imageUrl: variantImg,
            sortOrder: idx + 10,
          },
        });
      }

      return tx.product.findUnique({
        where: { id: product.id },
        include: { variants: true, images: true, category: true },
      });
    });

    revalidateStorefrontPaths({
      productSlugs: created ? [created.slug] : [slug],
      vendorSlugs: [vendor.slug],
    });

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("Unique constraint")
        ? "كود SKU مستخدم بالفعل، يرجى اختيار كود آخر"
        : "تعذر إضافة المنتج، تحقق من البيانات";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
