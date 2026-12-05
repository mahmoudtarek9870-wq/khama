import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { ProductSize } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { queryCatalogProducts } from "@/lib/catalog";
import { buildGarmentImageUrl } from "@/lib/garment-svg";
import { PRODUCT_SIZES } from "@/lib/constants";
import { vendorProductCreateSchema } from "@/lib/validations";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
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
      minPriceParam && !Number.isNaN(Number(minPriceParam))
        ? Number(minPriceParam)
        : undefined;
    const maxPrice =
      maxPriceParam && !Number.isNaN(Number(maxPriceParam))
        ? Number(maxPriceParam)
        : undefined;
    const limit =
      limitParam && !Number.isNaN(Number(limitParam))
        ? Number(limitParam)
        : undefined;

    const sort =
      sortParam === "price_asc" ||
      sortParam === "price_desc" ||
      sortParam === "rating"
        ? sortParam
        : "newest";

    const products = await queryCatalogProducts({
      q,
      categories,
      brands,
      sizes,
      colors,
      minPrice,
      maxPrice,
      sort,
      limit,
    });

    return NextResponse.json({ products });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل المنتجات حالياً" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "VENDOR" || !user.vendor) {
      return NextResponse.json(
        { error: "هذه العملية متاحة لحسابات التجار فقط" },
        { status: 403 }
      );
    }
    if (user.vendor.status !== "APPROVED") {
      return NextResponse.json(
        { error: "حساب البراند لم يتم تفعيله بعد لإضافة منتجات" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = vendorProductCreateSchema.safeParse(body);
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

    const baseSlug = data.title
      .toLowerCase()
      .replace(/[^\w\u0600-\u06FF\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 48);
    const slug = `${baseSlug || "product"}-${crypto.randomUUID().slice(0, 6)}`;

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
        const parsedChart = JSON.parse(data.sizeChartJson) as Record<
          string,
          unknown
        >;
        resolvedSizeChartJson = JSON.stringify({
          ...parsedChart,
          ...(data.cutType ? { cutType: data.cutType } : {}),
        });
      } catch {
        resolvedSizeChartJson = data.sizeChartJson;
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          vendorId: user.vendor!.id,
          categoryId: data.categoryId,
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
          brand: user.vendor!.storeName,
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
            brand: user.vendor!.storeName,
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

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("Unique constraint")
        ? "كود SKU مستخدم بالفعل، يرجى اختيار كود آخر"
        : "تعذر إضافة المنتج، تحقق من البيانات";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
